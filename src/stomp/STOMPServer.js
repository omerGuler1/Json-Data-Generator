const { v4: uuidv4 } = require('uuid');
const WebSocket = require('ws');

/**
 * STOMP Protocol Implementation
 * Handles STOMP frame parsing, client management, and topic subscriptions
 */
class STOMPServer {
  constructor(wss) {
    this.wss = wss;
    this.clients = new Map(); // clientId -> { ws, subscriptions, clientInfo }
    this.topics = new Map(); // topic -> Set of clientIds
    this.messageHistory = new Map(); // topic -> Array of recent messages
    this.maxHistoryPerTopic = 50;
    
    console.log('🔌 STOMP Server initialized with topic-based messaging');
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
    console.log(`📤 Creating STOMP frame: ${command}`);
    console.log(`📋 Frame content:`, frame.replace(/\0/g, '\\0').replace(/\n/g, '\\n'));
    return frame;
  }
  
  // Handle client connection
  handleConnection(ws, isSTOMPClient = false) {
    const clientId = uuidv4();
    
    if (isSTOMPClient) {
      console.log(`🔗 STOMP client connected: ${clientId}`);
      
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
          console.log(`📨 JSON message from STOMP client ${clientId}:`, jsonData.type);
          // Handle JSON messages (stats, etc.) via main handler
          if (this.onJSONMessage) {
            this.onJSONMessage(jsonData, ws, null);
          }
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
      console.log(`📥 Received STOMP message from ${clientId}:`, data.toString().replace(/\0/g, '\\0').replace(/\n/g, '\\n'));
      const frame = this.parseSTOMPFrame(data);
      console.log(`🔍 Parsed frame:`, frame);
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
    console.log(`✅ STOMP client ${clientId} connected successfully`);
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
    
    console.log(`📋 Client ${clientId} subscribed to topic: ${destination}`);
    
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
      
      console.log(`❌ Client ${clientId} unsubscribed from topic: ${destination}`);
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
    console.log(`📤 Publishing to topic: ${topic}`);
    console.log(`📋 Available topics: ${Array.from(this.topics.keys()).join(', ')}`);
    console.log(`👥 Subscribers for ${topic}: ${subscribers ? subscribers.size : 0}`);
    
    if (subscribers) {
      subscribers.forEach(clientId => {
        console.log(`📨 Sending message to client ${clientId} on topic ${topic}`);
        this.sendMessageToClient(clientId, topic, messageWithMeta);
      });
      
      console.log(`✅ Published to topic ${topic}: ${subscribers.size} subscribers`);
    } else {
      console.log(`⚠️ No subscribers found for topic: ${topic}`);
    }
    
    return messageWithMeta;
  }
  
  // Send message to specific client
  sendMessageToClient(clientId, destination, message, subscriptionId = null) {
    const client = this.clients.get(clientId);
    console.log(`📤 Attempting to send message to client ${clientId}`);
    console.log(`✅ Client exists: ${!!client}`);
    console.log(`🔗 WebSocket ready: ${client ? client.ws.readyState === WebSocket.OPEN : false}`);
    
    if (!client || client.ws.readyState !== WebSocket.OPEN) {
      console.log(`❌ Cannot send to client ${clientId}: ${!client ? 'Client not found' : 'WebSocket not ready'}`);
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
    console.log(`📨 Sending STOMP frame to client ${clientId}:`);
    console.log(`📋 Headers:`, headers);
    console.log(`📏 Frame length: ${frame.length} characters`);
    
    try {
      client.ws.send(frame);
      client.clientInfo.messagesSent++;
      console.log(`✅ Successfully sent message to client ${clientId}`);
    } catch (error) {
      console.error(`❌ Error sending message to client ${clientId}:`, error);
    }
  }
  
  // Clear message history (useful for testing)
  clearMessageHistory() {
    this.messageHistory.clear();
    console.log('🗑️ Message history cleared');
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
    console.log(`👋 STOMP client ${clientId} disconnected`);
  }
  
  // Get server stats
  getStats() {
    return {
      connectedClients: this.clients.size,
      activeTopics: this.topics.size,
      totalMessages: Array.from(this.messageHistory.values()).reduce((sum, hist) => sum + hist.length, 0),
      topics: Array.from(this.topics.entries()).map(([topic, subscribers]) => ({
        topic,
        subscriberCount: subscribers.size,
        messageHistory: this.messageHistory.get(topic)?.length || 0
      }))
    };
  }

  // Set JSON message handler (for dependency injection)
  setJSONMessageHandler(handler) {
    this.onJSONMessage = handler;
  }
}

module.exports = STOMPServer;
