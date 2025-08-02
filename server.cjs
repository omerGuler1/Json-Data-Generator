const WebSocket = require('ws');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

// STOMP Protocol Implementation
class STOMPServer {
  constructor(wss) {
  this.wss = wss;
  this.clients = new Map(); // clientId -> { ws, subscriptions, clientInfo }
  this.topics = new Map(); // topic -> Set of clientIds
  this.messageHistory = new Map(); // topic -> Array of recent messages
  this.maxHistoryPerTopic = 50;
  
  console.log(' STOMP Server initialized with topic-based messaging');
  }
  
  // Handle STOMP frame parsing
  parseSTOMPFrame(data) {
  const lines = data.toString().split('\n');
  const command = lines[0];
  const headers = {};
  let bodyStart = -1;
  
  for (let i = 1; i < lines.length; i++) {
  if (lines[i] === '') {
  bodyStart = i + 1;
  break;
  }
  const [key, ...values] = lines[i].split(':');
  headers[key] = values.join(':');
  }
  
  const body = bodyStart > -1 ? lines.slice(bodyStart).join('\n').replace(/\0$/, '') : '';
  
  return { command, headers, body };
  }
  
  // Create STOMP frame
  createSTOMPFrame(command, headers = {}, body = '') {
  let frame = command + '\n';
  
  for (const [key, value] of Object.entries(headers)) {
  frame += `${key}:${value}\n`;
  }
  
  frame += '\n' + body + '\0';
  console.log(` Creating STOMP frame: ${command}`);
  console.log(` Frame content:`, frame.replace(/\0/g, '\\0').replace(/\n/g, '\\n'));
  return frame;
  }
  
  // Handle client connection
  handleConnection(ws, isSTOMPClient = false) {
  const clientId = uuidv4();
  
  if (isSTOMPClient) {
  console.log(` STOMP client connected: ${clientId}`);
  
  this.clients.set(clientId, {
  ws,
  subscriptions: new Map(), // destination -> subscriptionId
  clientInfo: {
  connectedAt: new Date(),
  messagesSent: 0,
  messagesReceived: 0
  }
  });
  
  ws.on('message', (data) => {
  // Check if this is a JSON message from STOMP client
  try {
  const messageStr = data.toString();
  const jsonData = JSON.parse(messageStr);
  console.log(` JSON message from STOMP client ${clientId}:`, jsonData.type);
  // Handle JSON messages (stats, etc.) via main handler
  handleJSONMessage(jsonData, ws, null);
  } catch (e) {
  // Not JSON, process as STOMP frame
  this.handleSTOMPMessage(clientId, data);
  }
  });
  ws.on('close', () => this.handleDisconnection(clientId));
  }
  
  return clientId;
  }
  
  // Handle STOMP messages
  handleSTOMPMessage(clientId, data) {
  try {
  console.log(` Received STOMP message from ${clientId}:`, data.toString().replace(/\0/g, '\\0').replace(/\n/g, '\\n'));
  const frame = this.parseSTOMPFrame(data);
  console.log(` Parsed frame:`, frame);
  const client = this.clients.get(clientId);
  
  if (!client) return;
  
  client.clientInfo.messagesReceived++;
  
  switch (frame.command) {
  case 'CONNECT':
  case 'STOMP':
  this.handleConnect(clientId, frame);
  break;
  
  case 'SUBSCRIBE':
  this.handleSubscribe(clientId, frame);
  break;
  
  case 'UNSUBSCRIBE':
  this.handleUnsubscribe(clientId, frame);
  break;
  
  case 'SEND':
  this.handleSend(clientId, frame);
  break;
  
  case 'DISCONNECT':
  this.handleDisconnection(clientId);
  break;
  
  default:
  this.sendError(clientId, `Unknown command: ${frame.command}`);
  }
  } catch (error) {
  console.error('STOMP frame parsing error:', error);
  this.sendError(clientId, 'Invalid STOMP frame');
  }
  }
  
  // Handle CONNECT command
  handleConnect(clientId, frame) {
  const client = this.clients.get(clientId);
  if (!client) return;
  
  const response = this.createSTOMPFrame('CONNECTED', {
  'server': 'JSON-Data-Generator-STOMP/1.0',
  'session': clientId,
  'heart-beat': '0,0',
  'version': '1.2'
  });
  
  client.ws.send(response);
  console.log(` STOMP client ${clientId} connected successfully`);
  }
  
  // Handle SUBSCRIBE command
  handleSubscribe(clientId, frame) {
  const client = this.clients.get(clientId);
  if (!client) return;
  
  const destination = frame.headers.destination;
  const subscriptionId = frame.headers.id || uuidv4();
  
  if (!destination) {
  this.sendError(clientId, 'Missing destination header');
  return;
  }
  
  // Add client to topic
  if (!this.topics.has(destination)) {
  this.topics.set(destination, new Set());
  }
  this.topics.get(destination).add(clientId);
  client.subscriptions.set(destination, subscriptionId);
  
  console.log(` Client ${clientId} subscribed to topic: ${destination}`);
  /*
  // Send recent message history if available
  const history = this.messageHistory.get(destination);
  if (history && history.length > 0) {
  history.slice(-5).forEach(message => {
  this.sendMessageToClient(clientId, destination, message, subscriptionId);
  });
  }
 
  */
  
  // Send subscription confirmation
  const response = this.createSTOMPFrame('RECEIPT', {
  'receipt-id': frame.headers.receipt || subscriptionId
  });
  client.ws.send(response);
  }
  
  // Handle UNSUBSCRIBE command
  handleUnsubscribe(clientId, frame) {
  const client = this.clients.get(clientId);
  if (!client) return;
  
  const destination = frame.headers.destination;
  
  if (destination && this.topics.has(destination)) {
  this.topics.get(destination).delete(clientId);
  client.subscriptions.delete(destination);
  
  // Clean up empty topics
  if (this.topics.get(destination).size === 0) {
  this.topics.delete(destination);
  }
  
  console.log(` Client ${clientId} unsubscribed from topic: ${destination}`);
  }
  }
  
  // Handle SEND command 
  handleSend(clientId, frame) {
  const destination = frame.headers.destination;
  if (!destination) {
  this.sendError(clientId, 'Missing destination header');
  return;
  }
  
  try {
  const message = JSON.parse(frame.body);
  this.publishToTopic(destination, message, clientId);
  } catch (error) {
  this.sendError(clientId, 'Invalid JSON in message body');
  }
  }
  
  // Publish message to topic
  publishToTopic(topic, message, senderId = null) {
  // Add message to history
  if (!this.messageHistory.has(topic)) {
  this.messageHistory.set(topic, []);
  }
  
  const messageWithMeta = {
  ...message,
  _meta: {
  timestamp: new Date().toISOString(),
  topic,
  messageId: uuidv4(),
  senderId,
  // Preserve existing meta data (including title and destination from data generation)
  ...(message._meta || {})
  }
  };
  
  const history = this.messageHistory.get(topic);
  history.push(messageWithMeta);
  
  // Keep only recent messages
  if (history.length > this.maxHistoryPerTopic) {
  history.splice(0, history.length - this.maxHistoryPerTopic);
  }
  
  // Send to all subscribers
  const subscribers = this.topics.get(topic);
  console.log(` Publishing to topic: ${topic}`);
  console.log(` Available topics: ${Array.from(this.topics.keys()).join(', ')}`);
  console.log(` Subscribers for ${topic}: ${subscribers ? subscribers.size : 0}`);
  
  if (subscribers) {
  subscribers.forEach(clientId => {
  console.log(` Sending message to client ${clientId} on topic ${topic}`);
  this.sendMessageToClient(clientId, topic, messageWithMeta);
  });
  
  console.log(` Published to topic ${topic}: ${subscribers.size} subscribers`);
  } else {
  console.log(` No subscribers found for topic: ${topic}`);
  }
  
  return messageWithMeta;
  }
  
  // Send message to specific client
  sendMessageToClient(clientId, destination, message, subscriptionId = null) {
  const client = this.clients.get(clientId);
  console.log(` Attempting to send message to client ${clientId}`);
  console.log(` Client exists: ${!!client}`);
  console.log(` WebSocket ready: ${client ? client.ws.readyState === WebSocket.OPEN : false}`);
  
  if (!client || client.ws.readyState !== WebSocket.OPEN) {
  console.log(` Cannot send to client ${clientId}: ${!client ? 'Client not found' : 'WebSocket not ready'}`);
  return;
  }
 
  const subId = client.subscriptions.get(destination);
  const headers = {
  'destination': destination,
  'message-id': message._meta?.messageId || uuidv4(),
  'content-type': 'application/json'
  };
  
  if (subId) {
  headers['subscription'] = subId;
  }
  
  const frame = this.createSTOMPFrame('MESSAGE', headers, JSON.stringify(message, null, 2));
  console.log(` Sending STOMP frame to client ${clientId}:`);
  console.log(` Headers:`, headers);
  console.log(` Frame length: ${frame.length} characters`);
  
  try {
  client.ws.send(frame);
  client.clientInfo.messagesSent++;
  console.log(` Successfully sent message to client ${clientId}`);
  } catch (error) {
  console.error(` Error sending message to client ${clientId}:`, error);
  }
  }
  
  // Clear message history (useful for testing)
  clearMessageHistory() {
  this.messageHistory.clear();
  console.log(' Message history cleared');
  }
  
  // Send error to client
  sendError(clientId, errorMessage) {
  const client = this.clients.get(clientId);
  if (!client) return;
  
  const frame = this.createSTOMPFrame('ERROR', {
  'message': errorMessage
  }, errorMessage);
  
  client.ws.send(frame);
  }
  
  // Handle client disconnection
  handleDisconnection(clientId) {
  const client = this.clients.get(clientId);
  if (!client) return;
 
  // Remove from all topics by iterating Map keys (destinations)
  for (const topic of client.subscriptions.keys()) {
  if (this.topics.has(topic)) {
  this.topics.get(topic).delete(clientId);
 
  if (this.topics.get(topic).size === 0) {
  this.topics.delete(topic);
  }
  }
  }
  
  this.clients.delete(clientId);
  console.log(` STOMP client ${clientId} disconnected`);
  }
  
  // Get server stats
  getStats() {
  return {
  connectedClients: this.clients.size,
  activeTopics: this.topics.size,
  totalMessages: Array.from(this.messageHistory.values()).reduce((sum, history) => sum + history.length, 0),
  topics: Array.from(this.topics.entries()).map(([topic, subscribers]) => ({
  topic,
  subscriberCount: subscribers.size,
  messageHistory: this.messageHistory.get(topic)?.length || 0
  }))
  };
  }
 }

// Create templates directory if it doesn't exist
const templatesDir = path.join(__dirname, 'templates');
if (!fs.existsSync(templatesDir)) {
  fs.mkdirSync(templatesDir);
}

// Create WebSocket server
const wss = new WebSocket.Server({ port: 8080 });

// Initialize STOMP server
const stompServer = new STOMPServer(wss);

// Track active data generation sessions
const activeIntervals = new Map();

// Get comprehensive server statistics (STOMP + UI clients)
function getComprehensiveStats() {
  let uiClientCount = 0;
  let regularWSClients = 0;
  const uiTopics = new Set();
  const uiTopicSubscribers = new Map();
  
  // Count different client types
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      if (client._isSTOMPClient) {
        // STOMP clients are already counted in stompServer.getStats()
      } else if (client._isUIClient) {
        uiClientCount++;
        // Count UI subscriptions
        if (client._uiSubscriptions) {
          client._uiSubscriptions.forEach(topic => {
            uiTopics.add(topic);
            if (!uiTopicSubscribers.has(topic)) {
              uiTopicSubscribers.set(topic, 0);
            }
            uiTopicSubscribers.set(topic, uiTopicSubscribers.get(topic) + 1);
          });
        }
      } else {
        regularWSClients++;
      }
    }
  });
  
  // Get STOMP-specific stats
  const stompStats = stompServer.getStats();
  
  // Combine all topics
  const allTopics = new Set();
  const topicDetails = [];
  
  // Add STOMP topics
  stompStats.topics.forEach(topicInfo => {
    allTopics.add(topicInfo.topic);
    topicDetails.push({
      topic: topicInfo.topic,
      stompSubscribers: topicInfo.subscriberCount,
      uiSubscribers: uiTopicSubscribers.get(topicInfo.topic) || 0,
      totalSubscribers: topicInfo.subscriberCount + (uiTopicSubscribers.get(topicInfo.topic) || 0),
      messageHistory: topicInfo.messageHistory,
      type: 'STOMP + UI'
    });
  });
  
  // Add UI-only topics
  uiTopics.forEach(topic => {
    if (!stompStats.topics.some(t => t.topic === topic)) {
      allTopics.add(topic);
      topicDetails.push({
        topic: topic,
        stompSubscribers: 0,
        uiSubscribers: uiTopicSubscribers.get(topic) || 0,
        totalSubscribers: uiTopicSubscribers.get(topic) || 0,
        messageHistory: 0,
        type: 'UI Only'
      });
    }
  });
  
  return {
    // Client counts
    connectedClients: stompStats.connectedClients + uiClientCount + regularWSClients,
    stompClients: stompStats.connectedClients,
    uiClients: uiClientCount,
    regularWSClients: regularWSClients,
    
    // Topic statistics
    activeTopics: allTopics.size,
    stompTopics: stompStats.activeTopics,
    uiTopics: uiTopics.size,
    
    // Message statistics
    totalMessages: stompStats.totalMessages,
    
    // Detailed breakdown
    topics: topicDetails,
    
    // Active sessions
    activeGenerationSessions: activeIntervals.size,
    
    // Server info
    serverType: 'Hybrid WebSocket + STOMP',
    timestamp: new Date().toISOString()
  };
}

// Generate random data based on field type
function generateRandomValue(fieldType, config = {}) {
  switch (fieldType) {
    case 'string':
      return generateAdvancedString(config);
    
    case 'number':
      return generateAdvancedNumber(config);
    
    case 'boolean':
      return generateAdvancedBoolean(config);
    
    case 'array':
      return generateRandomArray(config);
    
    case 'object':
      return generateRandomObject(config);
      
    case 'mixed':
      return generateMixedValue(config);
    
    default:
      return 'unknown';
  }
}

// Generate advanced string values with patterns and configurations
function generateAdvancedString(config = {}) {
  const pattern = config.pattern || 'text';
  const length = config.length || { min: 3, max: 15 };
  const minLength = length.min || 3;
  const maxLength = length.max || 15;
  
  // Use custom values if provided
  if (pattern === 'custom' && config.customValues && config.customValues.length > 0) {
    return config.customValues[Math.floor(Math.random() * config.customValues.length)];
  }
  
  switch (pattern) {
    case 'alphanumeric':
      return generateAlphanumeric(minLength, maxLength);
    
    case 'email':
      return generateEmailLike();
    
    case 'url':
      return generateUrlLike();
    
    case 'uuid':
      return generateUuidLike();
    
    case 'text':
    default:
      // Original text generation logic
      const names = ['Alice', 'Bob', 'Charlie', 'Diana', 'Eve', 'Frank', 'Grace', 'Henry'];
      const adjectives = ['happy', 'clever', 'brave', 'kind', 'funny', 'smart', 'cool', 'awesome'];
      const nouns = ['developer', 'designer', 'manager', 'analyst', 'engineer', 'artist', 'writer', 'teacher'];
      const words = ['apple', 'banana', 'cherry', 'orange', 'grape', 'lemon', 'peach', 'berry'];
      
      if (Math.random() > 0.7) {
        return names[Math.floor(Math.random() * names.length)];
      } else if (Math.random() > 0.5) {
        return `${adjectives[Math.floor(Math.random() * adjectives.length)]} ${nouns[Math.floor(Math.random() * nouns.length)]}`;
      } else {
        return words[Math.floor(Math.random() * words.length)];
      }
  }
}

// Generate alphanumeric strings
function generateAlphanumeric(minLength, maxLength) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const length = Math.floor(Math.random() * (maxLength - minLength + 1)) + minLength;
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

// Generate email-like strings
function generateEmailLike() {
  const names = ['john', 'jane', 'alex', 'maria', 'david', 'sarah', 'mike', 'lisa'];
  const domains = ['gmail.com', 'yahoo.com', 'hotmail.com', 'example.com', 'test.org'];
  const name = names[Math.floor(Math.random() * names.length)];
  const domain = domains[Math.floor(Math.random() * domains.length)];
  const number = Math.random() > 0.5 ? Math.floor(Math.random() * 999) : '';
  return `${name}${number}@${domain}`;
}

// Generate URL-like strings
function generateUrlLike() {
  const protocols = ['https://', 'http://'];
  const domains = ['example.com', 'test.org', 'demo.net', 'sample.io', 'api.dev'];
  const paths = ['users', 'products', 'orders', 'dashboard', 'profile', 'settings'];
  
  const protocol = protocols[Math.floor(Math.random() * protocols.length)];
  const domain = domains[Math.floor(Math.random() * domains.length)];
  const path = Math.random() > 0.5 ? `/${paths[Math.floor(Math.random() * paths.length)]}` : '';
  const id = Math.random() > 0.7 ? `/${Math.floor(Math.random() * 1000)}` : '';
  
  return `${protocol}${domain}${path}${id}`;
}

// Generate UUID-like strings
function generateUuidLike() {
  const chars = '0123456789abcdef';
  const pattern = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx';
  return pattern.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return chars[v];
  });
}

// Generate advanced number values with decimal places and ranges
function generateAdvancedNumber(config = {}) {
  const min = config.min !== undefined ? config.min : 1;
  const max = config.max !== undefined ? config.max : 1000;
  const decimals = config.decimals || 0;
  const allowNegative = config.allowNegative || false;
  
  let value = Math.random() * (max - min) + min;
  
  // Apply negative possibility
  if (allowNegative && Math.random() > 0.5) {
    value = -value;
  }
  
  // Apply decimal places
  if (decimals > 0) {
    value = parseFloat(value.toFixed(decimals));
  } else {
    value = Math.floor(value);
  }
  
  return value;
}

// Generate advanced boolean values with custom probabilities
function generateAdvancedBoolean(config = {}) {
  const trueProbability = config.trueProbability !== undefined ? config.trueProbability : 50;
  return Math.random() * 100 < trueProbability;
}

// Generate random arrays based on configuration - supports unlimited depth
function generateRandomArray(config, currentDepth = 0, maxDepth = 10) {
  // Safety check to prevent infinite recursion
  if (currentDepth >= maxDepth) {
    console.warn(`Array generation stopped at depth ${currentDepth} to prevent infinite recursion`);
    return [];
  }

  const elementType = config.elementType || 'string';
  const lengthConfig = config.length || { min: 1, max: 5 };
  
  // Determine array length
  let arrayLength;
  if (typeof lengthConfig === 'number') {
    arrayLength = lengthConfig;
  } else {
    const min = lengthConfig.min || 1;
    const max = lengthConfig.max || 5;
    arrayLength = Math.floor(Math.random() * (max - min + 1)) + min;
  }
  
  const array = [];
  for (let i = 0; i < arrayLength; i++) {
    if (elementType === 'array') {
      // Recursive array generation with unlimited depth
      const nestedConfig = config.nestedConfig || {
        elementType: 'string',
        length: { min: 1, max: 3 }
      };
      array.push(generateRandomArray(nestedConfig, currentDepth + 1, maxDepth));
    } else if (elementType === 'object') {
      // Generate object elements
      const objectConfig = config.objectConfig || {
        objectSchema: {
          id: { type: 'number', random: true },
          name: { type: 'string', random: true }
        }
      };
      array.push(generateRandomValue('object', objectConfig));
    } else if (elementType === 'mixed') {
      // Generate mixed/heterogeneous elements
      const mixedConfig = config.mixedConfig || {
        mixedTypes: ['string', 'number', 'boolean'],
        typeConfigs: {
          string: {},
          number: { min: 1, max: 100 },
          boolean: {}
        }
      };
      array.push(generateRandomValue('mixed', mixedConfig));
    } else {
      // Regular element
      array.push(generateRandomValue(elementType, config.elementConfig || {}));
    }
  }
  
  return array;
}

// Generate random objects based on schema configuration
function generateRandomObject(config) {
  const schema = config.objectSchema || {
    id: { type: 'number', random: true },
    name: { type: 'string', random: true }
  };
  
  const obj = {};
  
  for (const [fieldName, fieldConfig] of Object.entries(schema)) {
    if (fieldConfig.random !== false) {
      if (fieldConfig.type === 'array') {
        // Handle arrays within objects
        const arrayConfig = fieldConfig.arrayConfig || {
          elementType: 'string',
          length: { min: 1, max: 3 }
        };
        obj[fieldName] = generateRandomArray(arrayConfig);
      } else if (fieldConfig.type === 'object') {
        // Handle nested objects
        obj[fieldName] = generateRandomObject({
          objectSchema: fieldConfig.objectSchema || {}
        });
      } else {
        // Handle primitive types with specific config
        obj[fieldName] = generateRandomValue(fieldConfig.type, fieldConfig);
      }
    } else {
      obj[fieldName] = fieldConfig.value !== undefined 
        ? fieldConfig.value 
        : generateRandomValue(fieldConfig.type, fieldConfig);
    }
  }
  
  return obj;
}

// Generate mixed/heterogeneous values with advanced configuration
function generateMixedValue(config) {
  const allowedTypes = config.mixedTypes || ['string', 'number', 'boolean'];
  const typeWeights = config.typeWeights || {};
  const typeConfigs = config.typeConfigs || {};
  
  // If no weights are specified, use equal probability
  if (Object.keys(typeWeights).length === 0) {
    const randomType = allowedTypes[Math.floor(Math.random() * allowedTypes.length)];
    const typeConfig = typeConfigs[randomType] || {};
    return generateRandomValue(randomType, typeConfig);
  }
  
  // Use weighted selection
  const weightedTypes = [];
  let totalWeight = 0;
  
  // Build weighted array based on type weights
  for (const type of allowedTypes) {
    const weight = typeWeights[type] || 20; // Default weight of 20 if not specified
    totalWeight += weight;
    
    // Add multiple entries based on weight
    for (let i = 0; i < weight; i++) {
      weightedTypes.push(type);
    }
  }
  
  // Select random type based on weights
  const randomType = weightedTypes[Math.floor(Math.random() * weightedTypes.length)];
  
  // Get the specific config for this type and generate value
  const typeConfig = typeConfigs[randomType] || {};
  
  // For array and object types in mixed context, use their nested configurations
  if (randomType === 'array' && typeConfig.elementType) {
    return generateRandomArray(typeConfig);
  } else if (randomType === 'object' && typeConfig.objectSchema) {
    return generateRandomObject(typeConfig);
  } else if (randomType === 'array') {
    // Default array config if not specified
    const defaultArrayConfig = {
      elementType: 'string',
      length: { min: 1, max: 3 },
      elementConfig: {}
    };
    return generateRandomArray({ ...defaultArrayConfig, ...typeConfig });
  } else if (randomType === 'object') {
    // Default object config if not specified
    const defaultObjectConfig = {
      objectSchema: {
        id: { type: 'number', random: true, min: 1, max: 1000 },
        name: { type: 'string', random: true }
      }
    };
    return generateRandomObject({ ...defaultObjectConfig, ...typeConfig });
  }
  
  return generateRandomValue(randomType, typeConfig);
}

// Parse nested array configuration to handle unlimited depth
function parseNestedArrayConfig(config, depth = 0) {
  if (!config || depth > 50) return config; // Safety limit
  
  if (config.elementType === 'array' && config.nestedConfig) {
    return {
      ...config,
      nestedConfig: parseNestedArrayConfig(config.nestedConfig, depth + 1)
    };
  }
  
  return config;
}

// Enhanced template system with topic support
function generateDataFromTemplate(template, options = {}) {
  const data = {};
  
  for (const [fieldName, fieldConfig] of Object.entries(template)) {
    let processedConfig = fieldConfig;
    
    // Parse nested array configurations for unlimited depth
    if (fieldConfig.type === 'array') {
      processedConfig = parseNestedArrayConfig(fieldConfig);
    }
    
    if (processedConfig.random) {
      data[fieldName] = generateRandomValue(processedConfig.type, processedConfig);
    } else {
      // Use fixed value if provided, otherwise generate random
      data[fieldName] = processedConfig.value !== undefined 
        ? processedConfig.value 
        : generateRandomValue(processedConfig.type, processedConfig);
    }
  }
  
  // Add template metadata if requested
  if (options.includeMetadata) {
    data._templateMeta = {
      templateName: options.templateName,
      generatedAt: new Date().toISOString(),
      instanceId: uuidv4()
    };
  }
  
  return data;
}

// Enhanced data generation with topic publishing
function startDataGeneration(templateData, options = {}) {
  const { 
    interval = 1000, 
    limit = Infinity,
    sessionId, 
    topics = [], 
    directClients = [],
    templateName = 'Unknown',
    topic = null,
    title = null,
    destination = null
  } = options;
  
  console.log(`🎯 Starting data generation for template: ${templateName}`);
  console.log(`📡 Publishing to topics: ${topics.length > 0 ? topics.join(', ') : 'None'}`);
  if (topic && title) {
    console.log(`🏷️ Topic: ${topic}, Title: ${title}, Destination: ${destination}`);
  }
  console.log(`🔗 Direct clients: ${directClients.length}`);
  console.log(`🔢 Generation limit: ${limit === Infinity ? 'Unlimited' : limit}`);
  
  let messageCount = 0;
  
  const generationInterval = setInterval(() => {
    // Check if limit is reached
    if (messageCount >= limit) {
      console.log(`✅ Reached generation limit (${limit}), stopping...`);
      clearInterval(generationInterval);
      
      // Remove from active intervals
      if (sessionId) {
        activeIntervals.delete(sessionId);
      }
      
      // Send completion message to direct clients
      directClients.forEach(ws => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({
            type: 'complete',
            message: `Data generation completed. Generated ${messageCount} items.`,
            totalGenerated: messageCount,
            templateName,
            timestamp: new Date().toISOString()
          }));
        }
      });
      
      return;
    }
    
    const data = generateDataFromTemplate(templateData, {
      includeMetadata: true,
      templateName
    });
    
    // Add topic and title metadata to the generated data
    if (topic && title && destination) {
      data._meta = {
        timestamp: new Date().toISOString(),
        topic: topic,
        title: title,
        destination: destination,
        messageId: uuidv4(),
        senderId: sessionId
      };
    }
    
    messageCount++;
    
    // Publish to STOMP topics
    topics.forEach(topicDestination => {
      stompServer.publishToTopic(topicDestination, data);
    });
    
    // Send to UI clients subscribed to topics (real-time updates)
    topics.forEach(topicDestination => {
      wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN && 
            client._isUIClient && 
            client._uiSubscriptions && 
            client._uiSubscriptions.has(topicDestination)) {
          console.log(`📨 Sending UI message to client for topic: ${topicDestination}`);
          client.send(JSON.stringify({
            type: 'ui_message',
            topic: topicDestination,
            message: data,
            messageId: uuidv4(),
            headers: { 'content-type': 'application/json' }
          }));
        }
      });
    });
    
    // Send to direct WebSocket clients (backward compatibility)
    directClients.forEach(ws => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({
          type: 'data',
          data: data,
          count: messageCount,
          total: limit === Infinity ? null : limit,
          topic: topics[0] || 'direct',
          timestamp: new Date().toISOString()
        }));
      }
    });
    
  }, interval);
  
  if (sessionId) {
    activeIntervals.set(sessionId, {
      interval: generationInterval,
      templateName,
      topics,
      limit,
      startTime: new Date(),
      messageCount: 0,
      getMessageCount: () => messageCount
    });
  }
  
  return generationInterval;
}

// Stop data generation
function stopDataGeneration(sessionId) {
  const session = activeIntervals.get(sessionId);
  if (session) {
    clearInterval(session.interval);
    activeIntervals.delete(sessionId);
    console.log(`⏹️ Stopped data generation for session: ${sessionId}`);
    return true;
  }
  return false;
}

// Load all templates
function loadTemplates() {
  const templates = [];
  
  try {
    const files = fs.readdirSync(templatesDir);
    
    for (const file of files) {
      if (path.extname(file) === '.json') {
        const templateName = path.basename(file, '.json');
        const templatePath = path.join(templatesDir, file);
        const content = JSON.parse(fs.readFileSync(templatePath, 'utf8'));
        templates.push({ name: templateName, content });
      }
    }
  } catch (error) {
    console.error('Error loading templates:', error);
  }
  
  return templates;
}

// Save template to file
function saveTemplate(name, template) {
  try {
    const templatePath = path.join(templatesDir, `${name}.json`);
    fs.writeFileSync(templatePath, JSON.stringify(template, null, 2));
    return true;
  } catch (error) {
    console.error('Error saving template:', error);
    return false;
  }
}

// Delete template file
function deleteTemplate(name) {
  try {
    const templatePath = path.join(templatesDir, `${name}.json`);
    if (fs.existsSync(templatePath)) {
      fs.unlinkSync(templatePath);
      return true;
    }
    return false;
  } catch (error) {
    console.error('Error deleting template:', error);
    return false;
  }
}

// Create some default templates
const defaultTemplates = {
  'User Profile': {
    name: { type: 'string', random: true },
    age: { type: 'number', random: true },
    active: { type: 'boolean', random: true },
    email: { type: 'string', random: true },
    tags: { 
      type: 'array', 
      elementType: 'string', 
      length: { min: 2, max: 4 }, 
      random: true 
    }
  },
  'Product': {
    title: { type: 'string', random: true },
    price: { type: 'number', random: true },
    inStock: { type: 'boolean', random: true },
    category: { type: 'string', random: true },
    images: { 
      type: 'array', 
      elementType: 'string', 
      length: { min: 1, max: 3 }, 
      random: true 
    },
    ratings: { 
      type: 'array', 
      elementType: 'number', 
      length: 5, 
      random: true,
      elementConfig: { min: 1, max: 5 }
    }
  },
  'Simple Counter': {
    count: { type: 'number', random: true },
    timestamp: { type: 'string', random: true },
    active: { type: 'boolean', random: true }
  },
  'Complex Data': {
    id: { type: 'number', random: true },
    name: { type: 'string', random: true },
    coordinates: { 
      type: 'array', 
      elementType: 'number', 
      length: 2, 
      random: true,
      elementConfig: { min: -100, max: 100 }
    },
    matrix: { 
      type: 'array', 
      elementType: 'array', 
      length: 3, 
      random: true,
      nestedConfig: {
        elementType: 'number',
        length: 3,
        elementConfig: { min: 0, max: 10 }
      }
    },
    features: { 
      type: 'array', 
      elementType: 'string', 
      length: { min: 3, max: 6 }, 
      random: true 
    }
  },
  'Deep Nested Arrays': {
    id: { type: 'number', random: true },
    name: { type: 'string', random: true },
    simpleArray: { 
      type: 'array', 
      elementType: 'string', 
      length: { min: 2, max: 4 }, 
      random: true 
    },
    matrix2D: { 
      type: 'array', 
      elementType: 'array', 
      length: 3, 
      random: true,
      nestedConfig: {
        elementType: 'number',
        length: 3,
        elementConfig: { min: 1, max: 9 }
      }
    },
    matrix3D: { 
      type: 'array', 
      elementType: 'array', 
      length: 2, 
      random: true,
      nestedConfig: {
        elementType: 'array',
        length: 2,
        nestedConfig: {
          elementType: 'number',
          length: 2,
          elementConfig: { min: 0, max: 1 }
        }
      }
    },
    deeplyNested: { 
      type: 'array', 
      elementType: 'array', 
      length: 2, 
      random: true,
      nestedConfig: {
        elementType: 'array',
        length: { min: 1, max: 2 },
        nestedConfig: {
          elementType: 'array',
          length: { min: 1, max: 3 },
          nestedConfig: {
            elementType: 'string',
            length: { min: 1, max: 2 }
          }
        }
      }
    }
  },
  'Advanced Data Types': {
    id: { type: 'number', random: true },
    name: { type: 'string', random: true },
    users: { 
      type: 'array', 
      elementType: 'object', 
      length: { min: 2, max: 4 }, 
      random: true,
      objectConfig: {
        objectSchema: {
          id: { type: 'number', random: true, min: 1, max: 1000 },
          name: { type: 'string', random: true },
          email: { type: 'string', random: true },
          active: { type: 'boolean', random: true },
          score: { type: 'number', random: true, min: 0, max: 100 }
        }
      }
    },
    mixedData: { 
      type: 'array', 
      elementType: 'mixed', 
      length: { min: 3, max: 6 }, 
      random: true,
      mixedConfig: {
        mixedTypes: ['string', 'number', 'boolean', 'array'],
        typeConfigs: {
          string: {},
          number: { min: 1, max: 999 },
          boolean: {},
          array: {
            elementType: 'number',
            length: { min: 1, max: 3 },
            elementConfig: { min: 1, max: 10 }
          }
        }
      }
    },
    nestedObjects: { 
      type: 'array', 
      elementType: 'array', 
      length: 2, 
      random: true,
      nestedConfig: {
        elementType: 'object',
        length: { min: 1, max: 3 },
        objectConfig: {
          objectSchema: {
            timestamp: { type: 'number', random: true },
            event: { type: 'string', random: true },
            metadata: { type: 'object', random: true, objectSchema: {
              source: { type: 'string', random: true },
              priority: { type: 'number', random: true, min: 1, max: 5 }
            }}
          }
        }
      }
    }
  },
  
  'Advanced Mixed Types Showcase': {
    id: { type: 'number', random: true },
    name: { type: 'string', random: true },
    // ID-like values with weighted probabilities
    identifiers: { 
      type: 'array', 
      elementType: 'mixed', 
      length: { min: 3, max: 6 }, 
      random: true,
      mixedConfig: {
        mixedTypes: ['string', 'number'],
        typeWeights: { string: 60, number: 40 },
        typeConfigs: {
          string: { 
            pattern: 'alphanumeric', 
            length: { min: 6, max: 12 } 
          },
          number: { 
            min: 100000, 
            max: 999999, 
            decimals: 0 
          }
        }
      }
    },
    // User input simulation
    userInputs: { 
      type: 'array', 
      elementType: 'mixed', 
      length: { min: 4, max: 8 }, 
      random: true,
      mixedConfig: {
        mixedTypes: ['string', 'number', 'boolean'],
        typeWeights: { string: 50, number: 30, boolean: 20 },
        typeConfigs: {
          string: { 
            pattern: 'custom',
            customValues: ['yes', 'no', 'maybe', 'hello world', 'test input', 'user@example.com', 'https://example.com']
          },
          number: { 
            min: 0, 
            max: 1000, 
            decimals: 2,
            allowNegative: true
          },
          boolean: {
            trueProbability: 70
          }
        }
      }
    },
    // API response simulation
    apiResponses: { 
      type: 'array', 
      elementType: 'mixed', 
      length: { min: 5, max: 10 }, 
      random: true,
      mixedConfig: {
        mixedTypes: ['string', 'number', 'boolean', 'object'],
        typeWeights: { string: 35, number: 25, boolean: 15, object: 25 },
        typeConfigs: {
          string: { 
            pattern: 'uuid'
          },
          number: { 
            min: 1, 
            max: 10000, 
            decimals: 0 
          },
          boolean: {
            trueProbability: 80
          },
          object: {
            objectSchema: {
              status: { type: 'string', random: true },
              code: { type: 'number', random: true, min: 200, max: 500 }
            }
          }
        }
      }
    },
    // Email-like patterns
    communications: { 
      type: 'array', 
      elementType: 'mixed', 
      length: { min: 3, max: 5 }, 
      random: true,
      mixedConfig: {
        mixedTypes: ['string'],
        typeWeights: { string: 100 },
        typeConfigs: {
          string: { 
            pattern: 'email'
          }
        }
      }
    },
    // URL patterns
    endpoints: { 
      type: 'array', 
      elementType: 'mixed', 
      length: { min: 2, max: 4 }, 
      random: true,
      mixedConfig: {
        mixedTypes: ['string'],
        typeWeights: { string: 100 },
        typeConfigs: {
          string: { 
            pattern: 'url'
          }
        }
      }
    },
    // Measurement data
    measurements: { 
      type: 'array', 
      elementType: 'mixed', 
      length: { min: 5, max: 12 }, 
      random: true,
      mixedConfig: {
        mixedTypes: ['number'],
        typeWeights: { number: 100 },
        typeConfigs: {
          number: { 
            min: 0, 
            max: 1000, 
            decimals: 3,
            allowNegative: false
          }
        }
      }
    }
  },
  
  // STOMP Event Templates with Topic Configuration
  'User Events (STOMP)': {
    userId: { type: 'number', random: true, min: 1000, max: 9999 },
    username: { type: 'string', random: true },
    email: { type: 'string', random: true },
    action: { 
      type: 'string', 
      random: false, 
      value: 'user_created'
    },
    timestamp: { type: 'string', random: true },
    metadata: {
      type: 'object',
      random: true,
      objectSchema: {
        source: { type: 'string', random: true },
        ipAddress: { type: 'string', random: true }
      }
    },
    _topicConfig: {
      topics: ['/topic/userCreated', '/topic/userEvents'],
      description: 'User creation and management events'
    }
  },
  
  'Device Status (STOMP)': {
    deviceId: { type: 'string', random: true },
    status: {
      type: 'string',
      random: false,
      value: 'online'
    },
    battery: { type: 'number', random: true, min: 0, max: 100 },
    temperature: { type: 'number', random: true, min: -10, max: 50 },
    location: {
      type: 'object',
      random: true,
      objectSchema: {
        lat: { type: 'number', random: true, min: -90, max: 90 },
        lng: { type: 'number', random: true, min: -180, max: 180 }
      }
    },
    sensors: {
      type: 'array',
      elementType: 'object',
      length: { min: 2, max: 5 },
      random: true,
      objectConfig: {
        objectSchema: {
          sensorId: { type: 'string', random: true },
          value: { type: 'number', random: true, min: 0, max: 1000 },
          unit: { type: 'string', random: true }
        }
      }
    },
    _topicConfig: {
      topics: ['/topic/deviceStatus', '/topic/iot/devices'],
      description: 'IoT device status and sensor readings'
    }
  },
  
  'Order Processing (STOMP)': {
    orderId: { type: 'string', random: true },
    customerId: { type: 'number', random: true, min: 1000, max: 9999 },
    status: {
      type: 'string',
      random: false,
      value: 'processing'
    },
    items: {
      type: 'array',
      elementType: 'object',
      length: { min: 1, max: 5 },
      random: true,
      objectConfig: {
        objectSchema: {
          productId: { type: 'string', random: true },
          quantity: { type: 'number', random: true, min: 1, max: 10 },
          price: { type: 'number', random: true, min: 10, max: 500 }
        }
      }
    },
    total: { type: 'number', random: true, min: 50, max: 2000 },
    paymentMethod: { type: 'string', random: true },
    _topicConfig: {
      topics: ['/topic/orderProcessing', '/topic/ecommerce/orders'],
      description: 'E-commerce order processing events'
    }
  },
  
  'System Metrics (STOMP)': {
    hostname: { type: 'string', random: true },
    cpuUsage: { type: 'number', random: true, min: 0, max: 100 },
    memoryUsage: { type: 'number', random: true, min: 0, max: 100 },
    diskUsage: { type: 'number', random: true, min: 0, max: 100 },
    networkIO: {
      type: 'object',
      random: true,
      objectSchema: {
        bytesIn: { type: 'number', random: true, min: 0, max: 1000000 },
        bytesOut: { type: 'number', random: true, min: 0, max: 1000000 }
      }
    },
    processes: {
      type: 'array',
      elementType: 'mixed',
      length: { min: 3, max: 8 },
      random: true,
      mixedConfig: {
        mixedTypes: ['string', 'number'],
        typeWeights: { string: 60, number: 40 },
        typeConfigs: {
          string: { pattern: 'alphanumeric', length: { min: 4, max: 12 } },
          number: { min: 100, max: 9999, decimals: 0 }
        }
      }
    },
    _topicConfig: {
      topics: ['/topic/systemMetrics', '/topic/monitoring/servers'],
      description: 'System performance and monitoring metrics'
    }
  }
};

// Save default templates if they don't exist
Object.entries(defaultTemplates).forEach(([name, template]) => {
  const templatePath = path.join(templatesDir, `${name}.json`);
  if (!fs.existsSync(templatePath)) {
    saveTemplate(name, template);
  }
});

// Handle JSON messages (shared between regular WebSocket and STOMP clients)
function handleJSONMessage(data, ws, sessionId) {
  switch (data.type) {
    case 'init':
      sessionId = uuidv4();
      const templates = loadTemplates(); // Load templates
      const templateObj = templates.find(t => t.name === data.templateName);
      
      if (templateObj) {
        const template = templateObj.content;
        
        // Validate required fields
        if (!data.topic || !data.title) {
          ws.send(JSON.stringify({ 
            type: 'error', 
            message: 'Topic and title are required' 
          }));
          break;
        }
        
        // Create STOMP destination using topic+title encoding
        const destination = `/topic/${data.topic}/${data.title}`;
        
        startDataGeneration(template, {
          interval: data.interval || 1000,
          limit: data.limit || Infinity,
          sessionId,
          topics: [destination], // Use encoded destination
          directClients: [ws],
          templateName: data.templateName,
          topic: data.topic,
          title: data.title,
          destination: destination,
          isUIClient: ws._isUIClient || false // Track if this is a UI client
        });
        
        ws.send(JSON.stringify({ 
          type: 'success', 
          message: `Started generating data for ${data.templateName} on ${destination}`,
          sessionId,
          topics: [destination],
          topic: data.topic,
          title: data.title,
          destination: destination
        }));
      } else {
        ws.send(JSON.stringify({ 
          type: 'error', 
          message: 'Template not found' 
        }));
      }
      break;
      
    case 'ui_subscribe':
      // Handle UI subscription (bypasses STOMP)
      console.log(`📢 UI client subscribed to: ${data.topic}`);
      ws._isUIClient = true;
      if (!ws._uiSubscriptions) {
        ws._uiSubscriptions = new Set();
      }
      ws._uiSubscriptions.add(data.topic);
      
      // Send confirmation
      ws.send(JSON.stringify({
        type: 'ui_subscribed',
        topic: data.topic,
        subscriptionId: data.subscriptionId
      }));
      break;
      
    case 'ui_unsubscribe':
      // Handle UI unsubscription
      console.log(`📢 UI client unsubscribed from: ${data.topic}`);
      if (ws._uiSubscriptions) {
        ws._uiSubscriptions.delete(data.topic);
      }
      break;
      
    case 'clear_history':
      // Clear message history for testing
      stompServer.clearMessageHistory();
      ws.send(JSON.stringify({
        type: 'success',
        message: 'Message history cleared'
      }));
      break;
      
    case 'ui_publish':
      // Handle UI publish (for testing)
      console.log(`📤 UI client published to: ${data.topic}`);
      // Broadcast to other UI clients subscribed to this topic
      wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN && 
            client._isUIClient && 
            client._uiSubscriptions && 
            client._uiSubscriptions.has(data.topic)) {
          client.send(JSON.stringify({
            type: 'ui_message',
            topic: data.topic,
            message: data.message,
            messageId: uuidv4(),
            headers: { 'content-type': 'application/json' }
          }));
        }
      });
      break;
      
    case 'stop':
      if (sessionId && stopDataGeneration(sessionId)) {
        ws.send(JSON.stringify({ 
          type: 'success', 
          message: 'Data generation stopped' 
        }));
      }
      break;
      
    case 'template':
      saveTemplate(data.name, data.template);
      const updatedTemplates = loadTemplates();
      
      // Broadcast to all regular WebSocket clients
      wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN && !client._isSTOMPClient) {
          client.send(JSON.stringify({ 
            type: 'templates', 
            templates: updatedTemplates 
          }));
        }
      });
      
      ws.send(JSON.stringify({ 
        type: 'success', 
        message: 'Template saved successfully' 
      }));
      break;
      
    case 'delete':
      try {
        const templatePath = path.join(templatesDir, `${data.name}.json`);
        fs.unlinkSync(templatePath);
        
        const remainingTemplates = loadTemplates();
        
        // Broadcast to all regular WebSocket clients
        wss.clients.forEach(client => {
          if (client.readyState === WebSocket.OPEN && !client._isSTOMPClient) {
            client.send(JSON.stringify({ 
              type: 'templates', 
              templates: remainingTemplates 
            }));
          }
        });
        
        ws.send(JSON.stringify({ 
          type: 'success', 
          message: `Template "${data.name}" deleted successfully` 
        }));
      } catch (error) {
        ws.send(JSON.stringify({ 
          type: 'error', 
          message: 'Failed to delete template' 
        }));
      }
      break;
      
    case 'get_templates':
      const allTemplates = loadTemplates();
      ws.send(JSON.stringify({ 
        type: 'templates', 
        templates: allTemplates 
      }));
      break;
      
    case 'stomp_stats':
      const stats = getComprehensiveStats();
      ws.send(JSON.stringify({
        type: 'stomp_stats',
        stats: stats
      }));
      break;
      
    default:
      ws.send(JSON.stringify({ 
        type: 'error', 
        message: `Unknown message type: ${data.type}` 
      }));
  }
}

wss.on('connection', (ws) => {
  console.log('🔌 New connection established');
  
  // Detect STOMP vs regular WebSocket clients
  let isSTOMPClient = false;
  let stompClientId = null;
  let sessionId = null;
  
  // Send templates after a short delay to allow STOMP detection
  const templateTimeout = setTimeout(() => {
    if (!isSTOMPClient) {
      const templates = loadTemplates();
      ws.send(JSON.stringify({ 
        type: 'templates', 
        templates: templates 
      }));
    }
  }, 100); // 100ms delay
  
  ws.on('message', (message) => {
    try {
      // Check if this is a STOMP frame
      const messageStr = message.toString();
      if (messageStr.startsWith('CONNECT') || messageStr.startsWith('STOMP')) {
        isSTOMPClient = true;
        ws._isSTOMPClient = true; // Mark WebSocket for broadcasting
        clearTimeout(templateTimeout); // Cancel template sending
        stompClientId = stompServer.handleConnection(ws, true);
        // Process the CONNECT frame immediately
        stompServer.handleSTOMPMessage(stompClientId, message);
        return;
      }
      
      // If this is a STOMP client, let STOMP server handle all messages
      if (isSTOMPClient && stompClientId) {
        return; // STOMP server will handle this message
      }
      
      // Handle regular WebSocket messages (backward compatibility)
      const data = JSON.parse(messageStr);
      handleJSONMessage(data, ws, sessionId);
      
    } catch (error) {
      console.error('Error processing message:', error);
      ws.send(JSON.stringify({ 
        type: 'error', 
        message: 'Failed to process message' 
      }));
    }
  });

  ws.on('close', () => {
    clearTimeout(templateTimeout); // Clean up timeout
    if (isSTOMPClient && stompClientId) {
      stompServer.handleDisconnection(stompClientId);
    } else {
      console.log('🔌 Regular WebSocket client disconnected');
      if (sessionId) {
        stopDataGeneration(sessionId);
      }
    }
  });
});

// Extract topics from template metadata
function extractTopicsFromTemplate(templateName, template) {
  const topics = [];
  
  // Check for topic configuration in template metadata
  if (template._topicConfig) {
    if (Array.isArray(template._topicConfig.topics)) {
      topics.push(...template._topicConfig.topics);
    }
  } else {
    // Generate default topic based on template name
    const defaultTopic = `/topic/${templateName.toLowerCase().replace(/\s+/g, '')}`;
    topics.push(defaultTopic);
  }
  
  return topics;
}

// Server startup messages
console.log('\n🚀 JSON Data Generator & STOMP Event Hub');
console.log('================================================');
console.log('📡 WebSocket Server: ws://localhost:8080');
console.log('🔄 STOMP Protocol: Enabled with topic-based messaging');
console.log('📂 Templates Directory: ./templates/');
console.log('🎯 Default Topics: Generated from template names');
console.log('================================================');
console.log('📖 STOMP Client Connection Guide:');
console.log('   1. Connect: STOMP frame to ws://localhost:8080');
console.log('   2. Subscribe: SUBSCRIBE\\ndestination:/topic/yourTopic\\n\\n\\0');
console.log('   3. Topics: /topic/userCreated, /topic/deviceStatus, etc.');
console.log('================================================\n');

process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down server...');
  wss.close(() => {
    console.log('✅ Server closed');
    process.exit(0);
  });
}); 