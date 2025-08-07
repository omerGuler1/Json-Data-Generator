const WebSocket = require('ws');
const { v4: uuidv4 } = require('uuid');

// Import our modular components
const STOMPServer = require('./src/stomp/STOMPServer');
const { loadTemplates, saveTemplate, deleteTemplate, extractTopicsFromTemplate } = require('./src/templates/templateManager');
const { startDataGeneration, stopDataGeneration, getSessionStats } = require('./src/sessions/sessionManager');
const { getComprehensiveStats } = require('./src/utils/stats');

// Create WebSocket server
const wss = new WebSocket.Server({ port: 8080 });

// Initialize STOMP server
const stompServer = new STOMPServer(wss);

// Session tracking
const activeIntervals = new Map();

console.log('🚀 JSON Data Generator Server started on port 8080');
console.log('📊 Features: WebSocket + STOMP Protocol + Real-time Data Generation');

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
        
        const generationSessionId = startDataGeneration(template, {
          interval: data.interval || 1000,
          limit: data.limit || Infinity,
          sessionId,
          topics: [destination], // Use encoded destination
          directClients: [ws],
          templateName: data.templateName,
          topic: data.topic,
          title: data.title,
          destination: destination,
          isUIClient: ws._isUIClient || false, // Track if this is a UI client
          stompServer: stompServer
        });
        
        ws.send(JSON.stringify({ 
          type: 'success', 
          message: `Started generating data for ${data.templateName} on ${destination}`,
          sessionId: generationSessionId,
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
      
    case 'stop':
      if (sessionId) {
        const stopped = stopDataGeneration(sessionId);
        ws.send(JSON.stringify({ 
          type: stopped ? 'success' : 'error', 
          message: stopped ? 'Data generation stopped' : 'No active session found' 
        }));
      } else {
        ws.send(JSON.stringify({ 
          type: 'error', 
          message: 'No active session to stop' 
        }));
      }
      break;
      
    case 'templates':
      const allTemplates = loadTemplates();
      ws.send(JSON.stringify({ 
        type: 'templates', 
        templates: allTemplates 
      }));
      break;
      
    case 'template':
      const saveResult = saveTemplate(data.name, data.template);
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
        type: saveResult ? 'success' : 'error', 
        message: saveResult ? 'Template saved successfully' : 'Failed to save template' 
      }));
      break;
      
    case 'delete':
      const deleteResult = deleteTemplate(data.name);
      const templatesAfterDelete = loadTemplates();
      
      // Broadcast updated template list to all clients
      wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN && !client._isSTOMPClient) {
          client.send(JSON.stringify({ 
            type: 'templates', 
            templates: templatesAfterDelete 
          }));
        }
      });
      
      ws.send(JSON.stringify({ 
        type: deleteResult ? 'success' : 'error', 
        message: deleteResult ? 'Template deleted successfully' : 'Failed to delete template' 
      }));
      break;
      
    case 'stats':
      const stats = getComprehensiveStats(wss, stompServer, { getSessionStats });
      ws.send(JSON.stringify({ 
        type: 'stats', 
        data: stats 
      }));
      break;
      
    default:
      ws.send(JSON.stringify({ 
        type: 'error', 
        message: `Unknown message type: ${data.type}` 
      }));
  }
}

// Set up the JSON message handler for STOMP server
stompServer.setJSONMessageHandler(handleJSONMessage);

// Handle WebSocket connections
wss.on('connection', (ws) => {
  let sessionId = null;
  let isSTOMPClient = false;
  let stompClientId = null;
  
  console.log('🔗 New WebSocket connection established');
  
  // Send templates list after a short delay (for UI clients)
  const templateTimeout = setTimeout(() => {
    if (!isSTOMPClient) {
      ws._isUIClient = true; // Mark as UI client for broadcasting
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
      console.error('❌ Error processing message:', error);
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
      console.log('👋 Regular WebSocket client disconnected');
      if (sessionId) {
        stopDataGeneration(sessionId);
      }
    }
  });
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down server...');
  
  // Stop all active data generation sessions
  const sessionStats = getSessionStats();
  if (sessionStats.totalActiveSessions > 0) {
    console.log(`🛑 Stopping ${sessionStats.totalActiveSessions} active sessions...`);
    sessionStats.sessions.forEach(session => {
      stopDataGeneration(session.sessionId);
    });
  }
  
  // Close WebSocket server
  wss.close(() => {
    console.log('✅ Server shutdown complete');
    process.exit(0);
  });
});

// Health check endpoint info
console.log('\n📖 Server Information:');
console.log('🌐 WebSocket URL: ws://localhost:8080');
console.log('📡 STOMP Support: Enabled');
console.log('📋 Template Management: Enabled');
console.log('📊 Real-time Data Generation: Enabled');
console.log('\n📖 STOMP Client Connection Guide:');
console.log('   1. Connect: STOMP frame to ws://localhost:8080');
console.log('   2. Subscribe: SUBSCRIBE\\ndestination:/topic/yourTopic\\n\\n\\0');
console.log('   3. Receive: JSON data messages on subscribed topics');
console.log('\\n🎯 Example Topics:');
console.log('   - /topic/users/production');
console.log('   - /topic/orders/staging');
console.log('   - /topic/devices/monitoring');
