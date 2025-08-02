# 🧩 JSON Data Generator & Visualizer

A real-time JSON data generator with **topic+title routing system** using STOMP protocol. Generate and visualize dynamic JSON data with granular message routing for external clients.

## 🎯 Key Features

### **🔐 Granular Message Routing**
- **Topic+Title Routing**: External clients only receive data from specific `topic` and `title` combinations
- **Message Isolation**: Clients subscribed to different topic/title combinations are completely isolated
- **STOMP Protocol**: Standard STOMP 1.2 over WebSocket for enterprise integration

### **📊 Real-time Data Generation**
- **Dynamic Templates**: Create complex JSON schemas with unlimited nesting
- **Live Visualization**: Real-time data display with color-coded type indicators
- **Custom Data Types**: UUID, email, URL patterns, precision numbers, weighted probabilities

### **🔄 External Client Integration**
- **STOMP Clients**: Connect any STOMP-compatible client (JavaScript, Python, Java, etc.)
- **Message History**: Automatic buffering with recent message replay
- **Real-time Streaming**: Live data streaming to multiple subscribers

## 🚀 Quick Start

### **1. Install Dependencies**
```bash
# Backend dependencies
npm install

# Frontend dependencies
cd frontend && npm install
```

### **2. Start the Application**
```bash
# Terminal 1: Start backend server
npm start

# Terminal 2: Start frontend (in new terminal)
cd frontend && npm run dev
```

### **3. Access the Application**
- **Frontend**: http://localhost:3000
- **STOMP Server**: ws://localhost:8080

## 📡 Using the Topic+Title Routing System

### **Frontend Configuration**
1. **Select Template**: Choose a JSON template (e.g., "User Events")
2. **Enter Topic**: Specify the topic (e.g., "users")
3. **Enter Title**: Specify the title (e.g., "new-registrations")
4. **Configure Generation**: Set limit and interval
5. **Start Generation**: Click "Start" to begin real-time data generation

### **External Client Subscription**
External clients subscribe to the combined destination: `/topic/{topic}/{title}`

**Example**: If you enter topic="users" and title="new-registrations", external clients subscribe to:
```
/topic/users/new-registrations
```

## 🔧 External Client Examples

### **JavaScript/Node.js Client**
```javascript
import { Client } from '@stomp/stompjs';

const client = new Client({
  brokerURL: 'ws://localhost:8080',
  reconnectDelay: 5000,
  heartbeatIncoming: 0,
  heartbeatOutgoing: 0,
  
  onConnect: () => {
    console.log('✅ Connected to JSON Data Generator');
    
    // Subscribe to specific topic+title combination
    client.subscribe('/topic/users/new-registrations', { id: 'user-sub' }, (message) => {
      const userData = JSON.parse(message.body);
      console.log('🆕 New user registration:', userData);
    });
    
    // Subscribe to device monitoring
    client.subscribe('/topic/devices/iot-sensors', { id: 'device-sub' }, (message) => {
      const deviceData = JSON.parse(message.body);
      console.log('📡 Device update:', deviceData);
    });
  },
  
  onDisconnect: () => {
    console.log('🔌 Disconnected');
  },
  
  onStompError: (frame) => {
    console.error('❌ STOMP Error:', frame.headers['message']);
  }
});

client.activate();
```

### **Python Client**
```python
import stomp
import json

class EventListener(stomp.ConnectionListener):
    def on_message(self, frame):
        data = json.loads(frame.body)
        destination = frame.headers.get('destination', 'unknown')
        
        print(f"📨 Received on {destination}:")
        print(json.dumps(data, indent=2))
    
    def on_connected(self, frame):
        print("✅ Connected to JSON Data Generator")
        
        # Subscribe to specific topic+title combinations
        self.conn.subscribe(destination='/topic/users/new-registrations', id=1)
        self.conn.subscribe(destination='/topic/devices/iot-sensors', id=2)

# Connect to STOMP server
conn = stomp.Connection([('localhost', 8080)])
conn.set_listener('', EventListener())
conn.connect()

print("🎧 Listening for events...")
```

## 📋 Available Templates

| Template Name | Description | Use Case |
|---------------|-------------|----------|
| **User Events (STOMP)** | User registration and profile data | CRM, Analytics |
| **Device Status (STOMP)** | IoT device monitoring data | IoT, Monitoring |
| **Order Processing (STOMP)** | E-commerce order events | E-commerce, Fulfillment |
| **System Metrics (STOMP)** | Server performance metrics | DevOps, Monitoring |
| **Simple Counter** | Basic counter data | Testing, Development |
| **Product** | Product catalog data | E-commerce, Inventory |

## 🔍 Message Structure

### **Generated Data Format**
```json
{
  "userId": 1234,
  "username": "alice_developer",
  "email": "alice@example.com",
  "action": "user_created",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "_meta": {
    "timestamp": "2024-01-15T10:30:00.000Z",
    "topic": "users",
    "title": "new-registrations",
    "destination": "/topic/users/new-registrations",
    "messageId": "msg-uuid-here",
    "senderId": null
  }
}
```

## 🧪 Testing

### **Run Test Suite**
```bash
# Run comprehensive topic+title routing tests
npm test

# Run validation tests
npm run test:validation
```

### **Manual Testing with External Client**
```bash
# Start the external client for manual testing
node realtime-client.cjs
```

## 🏗️ Architecture

### **Backend (Node.js)**
- **STOMP Server**: Handles STOMP protocol over WebSocket
- **Topic Management**: Manages topic+title subscriptions
- **Message Routing**: Routes messages to correct subscribers
- **Data Generation**: Generates JSON data from templates

### **Frontend (React 18)**
- **Template Selection**: Choose from available JSON templates
- **Topic/Title Input**: Configure routing parameters
- **Real-time Visualization**: Display generated data with color coding
- **Live Updates**: Real-time data display

### **Message Flow**
```
1. User configures topic+title in frontend
2. Frontend sends generation request to backend
3. Backend creates destination: /topic/{topic}/{title}
4. Backend generates data and publishes to destination
5. External clients subscribed to destination receive messages
6. Frontend displays generated data in real-time
```

## 📚 API Reference

### **WebSocket Messages (Frontend ↔ Backend)**

#### **Start Data Generation**
```json
{
  "type": "init",
  "templateName": "User Events (STOMP)",
  "topic": "users",
  "title": "new-registrations",
  "limit": 100,
  "interval": 1000
}
```

#### **Generation Response**
```json
{
  "type": "init_response",
  "success": true,
  "message": "Data generation started",
  "destination": "/topic/users/new-registrations"
}
```

### **STOMP Protocol (External Clients)**
- **Broker URL**: `ws://localhost:8080`
- **Destination Format**: `/topic/{topic}/{title}`
- **Message Format**: JSON with metadata
- **Heartbeat**: Disabled (set to 0)

## 🔧 Development

### **Project Structure**
```
intern1-main/
├── server.cjs              # STOMP server with routing logic
├── frontend/               # React application
│   ├── src/
│   │   ├── components/     # React components
│   │   └── utils/          # WebSocket utilities
│   └── package.json
├── templates/              # JSON data templates
├── test-*.cjs             # Test files
├── realtime-client.cjs     # External STOMP client
└── README.md
```

### **Key Files**
- **`server.cjs`**: Main STOMP server with topic+title routing
- **`frontend/src/components/Input.jsx`**: Topic/title input form
- **`frontend/src/utils/clientSocket.js`**: WebSocket client
- **`realtime-client.cjs`**: External STOMP client for testing

## 🛠️ Technologies

- **Backend**: Node.js, WebSocket, STOMP 1.2
- **Frontend**: React 18, Tailwind CSS, Vite
- **Protocol**: STOMP over WebSocket
- **Testing**: Custom test suite with multiple clients

---

**Built with modern web technologies for real-time data generation and enterprise integration.**