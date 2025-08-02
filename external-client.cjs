const { Client } = require('@stomp/stompjs');
const WebSocket = require('ws');

const SERVER_URL = 'ws://localhost:8080';

// Get topic and title from command line args with defaults
const TOPIC = process.argv[2] || 'userCreated';
const TITLE = process.argv[3] || 'production';

const DESTINATION = `/topic/${TOPIC}/${TITLE}`;

const client = new Client({
  brokerURL: SERVER_URL,
  connectHeaders: {
    'accept-version': '1.2,1.1,1.0',
    'heart-beat': '0,0',
  },
  debug: (msg) => {
    console.log('DEBUG:', msg);
  },
  webSocketFactory: () => new WebSocket(SERVER_URL),
  reconnectDelay: 5000,
  onConnect: () => {
    console.log('✅ Connected to STOMP server');

    client.subscribe(DESTINATION, (message) => {
      console.log('Message callback fired');
      console.log('Raw body:', message.body);
      try {
        const data = JSON.parse(message.body);
        console.log('Parsed JSON:');
        console.log(JSON.stringify(data, null, 2));
      } catch (err) {
        console.error('JSON parse error:', err);
      }
    });
    console.log(`Subscribed to: ${DESTINATION}`);
  },
  onStompError: (frame) => {
    console.error('STOMP ERROR:', frame.headers['message']);
  },
  onWebSocketClose: (evt) => {
    console.log('WebSocket closed:', evt.reason);
  },
  onWebSocketError: (evt) => {
    console.error('WebSocket error:', evt);
  }
});

console.log('Activating client...');
client.activate();

process.on('SIGINT', () => {
  console.log('\nShutting down client...');
  client.deactivate();
  process.exit(0);
});
