class WebSocketManager {
  constructor() {
    this.ws = null;
    this.listeners = new Map();
    this.isConnected = false;
    this.isConnecting = false;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.reconnectDelay = 1000;
    this.url = null;
    this.pendingRequests = []; // Store requests made before connection
  }

  connect(url = 'ws://localhost:8080') {
    // Prevent multiple simultaneous connection attempts
    if (this.isConnecting || this.isConnected) {
      console.log('🔄 WebSocket already connecting or connected');
      return;
    }

    // Store the URL for reconnection attempts
    this.url = url;
    this.isConnecting = true;

    try {
      console.log('🔌 Attempting to connect to WebSocket server...');
      this.ws = new WebSocket(url);
      
      this.ws.onopen = () => {
        console.log('✅ Connected to WebSocket server');
        this.isConnected = true;
        this.isConnecting = false;
        this.reconnectAttempts = 0;
        this.emit('connected');
        
        // Process any pending requests
        this.pendingRequests.forEach(request => {
          this.send(request);
        });
        this.pendingRequests = [];
      };

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          console.log('📨 Received from server:', data);
          this.emit('message', data);
          
          // Emit specific event types
          if (data.type) {
            this.emit(data.type, data);
          }
        } catch (error) {
          console.error('Error parsing message:', error);
        }
      };

      this.ws.onclose = (event) => {
        console.log('🔌 Disconnected from WebSocket server', event.code, event.reason);
        this.isConnected = false;
        this.isConnecting = false;
        this.emit('disconnected');
        
        // Attempt to reconnect only if it wasn't a manual close
        if (event.code !== 1000 && this.reconnectAttempts < this.maxReconnectAttempts) {
          setTimeout(() => {
            this.reconnectAttempts++;
            console.log(`🔄 Reconnecting... (attempt ${this.reconnectAttempts})`);
            this.connect(this.url);
          }, this.reconnectDelay);
        }
      };

      this.ws.onerror = (error) => {
        console.error('❌ WebSocket error:', error);
        this.isConnecting = false;
        this.emit('error', error);
      };

    } catch (error) {
      console.error('Failed to create WebSocket connection:', error);
      this.isConnecting = false;
    }
  }

  disconnect() {
    if (this.ws) {
      console.log('👋 Manually disconnecting WebSocket');
      this.ws.close(1000, 'Manual disconnect'); // Code 1000 = normal closure
      this.ws = null;
      this.isConnected = false;
      this.isConnecting = false;
    }
  }

  send(data) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        const message = JSON.stringify(data);
        console.log('📤 Sending to server:', data);
        this.ws.send(message);
        return true;
      } catch (error) {
        console.error('Error sending message:', error);
        return false;
      }
    } else {
      console.warn('WebSocket is not connected, queuing request');
      // Queue the request if not connected
      this.pendingRequests.push(data);
      return false;
    }
  }

  // Request templates explicitly
  requestTemplates() {
    return this.send({
      type: 'get_templates'
    });
  }

  // Event listener management
  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event).push(callback);
  }

  off(event, callback) {
    if (this.listeners.has(event)) {
      const callbacks = this.listeners.get(event);
      const index = callbacks.indexOf(callback);
      if (index > -1) {
        callbacks.splice(index, 1);
      }
    }
  }

  emit(event, data) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error(`Error in event listener for ${event}:`, error);
        }
      });
    }
  }

  // Convenience methods for specific actions
  startDataGeneration(templateName, topic, title, limit, interval) {
    return this.send({
      type: 'init',
      templateName: templateName,
      topic: topic,
      title: title,
      limit: parseInt(limit),
      interval: parseInt(interval)
    });
  }

  stopDataGeneration() {
    return this.send({
      type: 'stop'
    });
  }

  saveTemplate(name, template) {
    return this.send({
      type: 'template',
      name,
      template
    });
  }

  deleteTemplate(name) {
    return this.send({
      type: 'delete',
      name
    });
  }
}

// Create a singleton instance
const socketManager = new WebSocketManager();

export default socketManager; 