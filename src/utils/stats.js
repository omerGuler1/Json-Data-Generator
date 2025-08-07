const WebSocket = require('ws');

/**
 * Server Statistics and Monitoring
 * Provides comprehensive stats about server performance and client connections
 */

// Get comprehensive server statistics (STOMP + UI clients)
function getComprehensiveStats(wss, stompServer, sessionManager) {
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
  
  // Get session stats
  const sessionStats = sessionManager.getSessionStats();
  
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
    
    // Session statistics
    activeSessions: sessionStats.totalActiveSessions,
    totalMessagesGenerated: sessionStats.totalMessagesGenerated,
    
    // Detailed breakdown
    topics: topicDetails,
    sessions: sessionStats.sessions,
    
    // Server info
    serverType: 'Hybrid WebSocket + STOMP',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  };
}

// Get memory usage statistics
function getMemoryStats() {
  const memUsage = process.memoryUsage();
  
  return {
    rss: Math.round(memUsage.rss / 1024 / 1024 * 100) / 100, // MB
    heapTotal: Math.round(memUsage.heapTotal / 1024 / 1024 * 100) / 100, // MB
    heapUsed: Math.round(memUsage.heapUsed / 1024 / 1024 * 100) / 100, // MB
    external: Math.round(memUsage.external / 1024 / 1024 * 100) / 100, // MB
    arrayBuffers: Math.round(memUsage.arrayBuffers / 1024 / 1024 * 100) / 100 // MB
  };
}

// Get performance metrics
function getPerformanceMetrics() {
  const cpuUsage = process.cpuUsage();
  
  return {
    nodeVersion: process.version,
    platform: process.platform,
    arch: process.arch,
    pid: process.pid,
    uptime: process.uptime(),
    cpuUsage: {
      user: cpuUsage.user,
      system: cpuUsage.system
    },
    memory: getMemoryStats()
  };
}

// Format stats for display
function formatStatsForDisplay(stats) {
  return {
    summary: {
      totalClients: stats.connectedClients,
      activeTopics: stats.activeTopics,
      activeSessions: stats.activeSessions,
      totalMessages: stats.totalMessages,
      uptime: `${Math.floor(stats.uptime / 3600)}h ${Math.floor((stats.uptime % 3600) / 60)}m`
    },
    clients: {
      stomp: stats.stompClients,
      ui: stats.uiClients,
      regular: stats.regularWSClients
    },
    topics: {
      total: stats.activeTopics,
      stompOnly: stats.stompTopics,
      uiOnly: stats.uiTopics,
      details: stats.topics
    },
    sessions: stats.sessions,
    server: {
      type: stats.serverType,
      timestamp: stats.timestamp
    }
  };
}

module.exports = {
  getComprehensiveStats,
  getMemoryStats,
  getPerformanceMetrics,
  formatStatsForDisplay
};
