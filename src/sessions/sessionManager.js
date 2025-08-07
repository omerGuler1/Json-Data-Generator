const { v4: uuidv4 } = require('uuid');
const { generateDataFromTemplate } = require('../generators/dataGenerator');

/**
 * Session Management System
 * Handles data generation sessions, intervals, and client management
 */

const activeIntervals = new Map(); // sessionId -> interval reference

// Enhanced data generation with topic publishing
function startDataGeneration(templateData, options = {}) {
  const { 
    interval = 1000, 
    limit = Infinity,
    sessionId = uuidv4(), 
    topics = [], 
    directClients = [],
    templateName = 'Unknown',
    topic = null,
    title = null,
    destination = null,
    stompServer = null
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
      
      // Send completion message to direct clients
      directClients.forEach(client => {
        if (client.readyState === 1) { // WebSocket.OPEN
          client.send(JSON.stringify({
            type: 'complete',
            message: `Data generation completed. Generated ${messageCount} messages.`,
            totalGenerated: messageCount,
            sessionId: sessionId
          }));
        }
      });
      
      // Clean up session
      activeIntervals.delete(sessionId);
      return;
    }
    
    try {
      // Generate data from template
      const data = generateDataFromTemplate(templateData, { 
        templateName,
        includeMetadata: true 
      });
      
      messageCount++;
      
      // Add session metadata
      const messageWithSessionMeta = {
        ...data,
        _meta: {
          ...data._meta,
          sessionId: sessionId,
          messageNumber: messageCount,
          totalLimit: limit,
          topic: topic,
          title: title,
          destination: destination,
          templateName: templateName
        }
      };
      
      console.log(`📊 Generated message ${messageCount}/${limit === Infinity ? '∞' : limit} for template: ${templateName}`);
      
      // Send to direct WebSocket clients (UI)
      directClients.forEach(client => {
        if (client.readyState === 1) { // WebSocket.OPEN
          try {
            client.send(JSON.stringify({
              type: 'data',
              data: messageWithSessionMeta,
              count: messageCount,
              total: limit,
              sessionId: sessionId,
              templateName: templateName
            }));
          } catch (clientError) {
            console.error(`❌ Error sending to direct client:`, clientError);
          }
        }
      });
      
      // Publish to STOMP topics (external clients)
      if (stompServer && topics.length > 0) {
        topics.forEach(topicName => {
          try {
            stompServer.publishToTopic(topicName, messageWithSessionMeta, sessionId);
          } catch (topicError) {
            console.error(`❌ Error publishing to topic ${topicName}:`, topicError);
          }
        });
      }
      
    } catch (error) {
      console.error(`❌ Error generating data for template ${templateName}:`, error);
      
      // Send error to direct clients
      directClients.forEach(client => {
        if (client.readyState === 1) {
          client.send(JSON.stringify({
            type: 'error',
            message: `Error generating data: ${error.message}`,
            sessionId: sessionId
          }));
        }
      });
      
      // Stop generation on error
      clearInterval(generationInterval);
      activeIntervals.delete(sessionId);
    }
  }, interval);
  
  // Store interval reference for cleanup
  activeIntervals.set(sessionId, {
    interval: generationInterval,
    templateName: templateName,
    startTime: new Date(),
    messageCount: () => messageCount,
    limit: limit,
    topics: topics,
    directClients: directClients.length
  });
  
  console.log(`🚀 Data generation session started: ${sessionId}`);
  return sessionId;
}

// Stop data generation
function stopDataGeneration(sessionId) {
  if (activeIntervals.has(sessionId)) {
    const sessionInfo = activeIntervals.get(sessionId);
    clearInterval(sessionInfo.interval);
    activeIntervals.delete(sessionId);
    
    console.log(`🛑 Stopped data generation session: ${sessionId} (${sessionInfo.templateName})`);
    console.log(`📊 Generated ${sessionInfo.messageCount()} messages`);
    return true;
  } else {
    console.log(`⚠️ Session not found: ${sessionId}`);
    return false;
  }
}

// Stop all active sessions
function stopAllSessions() {
  const sessionIds = Array.from(activeIntervals.keys());
  console.log(`🛑 Stopping ${sessionIds.length} active sessions`);
  
  sessionIds.forEach(sessionId => {
    stopDataGeneration(sessionId);
  });
  
  return sessionIds.length;
}

// Get active session statistics
function getSessionStats() {
  const sessions = Array.from(activeIntervals.entries()).map(([sessionId, sessionInfo]) => ({
    sessionId,
    templateName: sessionInfo.templateName,
    startTime: sessionInfo.startTime,
    uptime: Date.now() - sessionInfo.startTime.getTime(),
    messageCount: sessionInfo.messageCount(),
    limit: sessionInfo.limit,
    topics: sessionInfo.topics,
    directClients: sessionInfo.directClients,
    isRunning: true
  }));
  
  return {
    totalActiveSessions: sessions.length,
    sessions: sessions,
    totalMessagesGenerated: sessions.reduce((sum, session) => sum + session.messageCount, 0)
  };
}

// Check if session exists and is active
function isSessionActive(sessionId) {
  return activeIntervals.has(sessionId);
}

// Get session info
function getSessionInfo(sessionId) {
  if (!activeIntervals.has(sessionId)) {
    return null;
  }
  
  const sessionInfo = activeIntervals.get(sessionId);
  return {
    sessionId,
    templateName: sessionInfo.templateName,
    startTime: sessionInfo.startTime,
    uptime: Date.now() - sessionInfo.startTime.getTime(),
    messageCount: sessionInfo.messageCount(),
    limit: sessionInfo.limit,
    topics: sessionInfo.topics,
    directClients: sessionInfo.directClients,
    isRunning: true
  };
}

// Cleanup orphaned sessions (sessions without active clients)
function cleanupOrphanedSessions() {
  const orphanedSessions = [];
  
  for (const [sessionId, sessionInfo] of activeIntervals) {
    // Check if any direct clients are still connected
    const activeClients = sessionInfo.directClients.filter(client => client.readyState === 1);
    
    if (activeClients.length === 0 && sessionInfo.topics.length === 0) {
      orphanedSessions.push(sessionId);
    }
  }
  
  orphanedSessions.forEach(sessionId => {
    console.log(`🧹 Cleaning up orphaned session: ${sessionId}`);
    stopDataGeneration(sessionId);
  });
  
  return orphanedSessions.length;
}

module.exports = {
  startDataGeneration,
  stopDataGeneration,
  stopAllSessions,
  getSessionStats,
  isSessionActive,
  getSessionInfo,
  cleanupOrphanedSessions,
  activeIntervals // Export for external access if needed
};
