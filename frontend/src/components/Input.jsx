import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import socketManager from '../utils/clientSocket';
import Block from './Block';

const Input = () => {
  const [templates, setTemplates] = useState([]);
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [topic, setTopic] = useState('');
  const [title, setTitle] = useState('');
  const [limit, setLimit] = useState(10);
  const [interval, setInterval] = useState(1000);
  const [isGenerating, setIsGenerating] = useState(false);
  const [receivedData, setReceivedData] = useState([]);
  const [connectionStatus, setConnectionStatus] = useState('disconnected');
  const [notification, setNotification] = useState(null);

  useEffect(() => {
    // Set up event listeners first
    const handleConnected = () => {
      setConnectionStatus('connected');
      showNotification('Connected to server', 'success');
      // Request templates after connection is established
      socketManager.requestTemplates();
    };

    const handleDisconnected = () => {
      setConnectionStatus('disconnected');
      setIsGenerating(false);
      showNotification('Disconnected from server', 'error');
    };

    const handleTemplates = (data) => {
      console.log('📋 Templates received:', data.templates);
      setTemplates(data.templates || []);
      if (data.templates && data.templates.length > 0 && !selectedTemplate) {
        setSelectedTemplate(data.templates[0].name);
      }
    };

    const handleData = (data) => {
      setReceivedData(prev => {
        const newData = [...prev, { 
          ...data.data, 
          _count: data.count, 
          _total: data.total,
          _timestamp: Date.now()
        }];
        // Keep only last 50 items for performance
        return newData.slice(-50);
      });
    };

    const handleComplete = (data) => {
      setIsGenerating(false);
      showNotification(data.message, 'success');
    };

    const handleError = (data) => {
      setIsGenerating(false);
      showNotification(data.message, 'error');
    };

    // Set initial connection status
    setConnectionStatus(socketManager.isConnected ? 'connected' : 'disconnected');

    // Set up event listeners
    socketManager.on('connected', handleConnected);
    socketManager.on('disconnected', handleDisconnected);
    socketManager.on('templates', handleTemplates);
    socketManager.on('data', handleData);
    socketManager.on('complete', handleComplete);
    socketManager.on('error', handleError);

    // Connect to WebSocket only if not already connected or connecting
    if (!socketManager.isConnected && !socketManager.isConnecting) {
      socketManager.connect();
    } else if (socketManager.isConnected) {
      // If already connected, request templates immediately
      socketManager.requestTemplates();
    }

    return () => {
      socketManager.off('connected', handleConnected);
      socketManager.off('disconnected', handleDisconnected);
      socketManager.off('templates', handleTemplates);
      socketManager.off('data', handleData);
      socketManager.off('complete', handleComplete);
      socketManager.off('error', handleError);
    };
  }, []); // Empty dependency array - only run once

  const showNotification = (message, type) => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3000);
  };

  const handleStart = (e) => {
    e.preventDefault();
    
    if (!selectedTemplate) {
      showNotification('Please select a template', 'error');
      return;
    }

    if (!topic.trim()) {
      showNotification('Please enter a topic', 'error');
      return;
    }

    if (!title.trim()) {
      showNotification('Please enter a title', 'error');
      return;
    }

    if (limit <= 0 || interval <= 0) {
      showNotification('Please enter valid positive numbers', 'error');
      return;
    }

    setReceivedData([]);
    setIsGenerating(true);
    
    const success = socketManager.startDataGeneration(selectedTemplate, topic.trim(), title.trim(), limit, interval);
    if (!success) {
      setIsGenerating(false);
      showNotification('Failed to start data generation', 'error');
    }
  };

  const handleStop = () => {
    setIsGenerating(false);
    socketManager.stopDataGeneration();
    showNotification('Data generation stopped', 'info');
  };

  const handleClear = () => {
    setReceivedData([]);
    showNotification('Data cleared', 'info');
  };

  const getConnectionStatusColor = () => {
    switch (connectionStatus) {
      case 'connected': return 'bg-green-400';
      case 'disconnected': return 'bg-red-400';
      default: return 'bg-yellow-400';
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      {/* Notification */}
      {notification && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-2 rounded-lg text-white animate-fade-in ${
          notification.type === 'success' ? 'bg-green-500' :
          notification.type === 'error' ? 'bg-red-500' :
          'bg-blue-500'
        }`}>
          {notification.message}
        </div>
      )}

      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-800 mb-2">
            JSON Data Generator & Visualizer
          </h1>
          <p className="text-gray-600">
            Generate and visualize real-time JSON data streams
          </p>
          
          {/* Connection Status */}
          <div className="flex items-center justify-center mt-4 space-x-2">
            <div className={`w-3 h-3 rounded-full ${getConnectionStatusColor()}`}></div>
            <span className="text-sm text-gray-600 capitalize">{connectionStatus}</span>
          </div>
        </div>

        {/* Navigation */}
        <div className="flex justify-center space-x-4 mb-8">
          <Link to="/" className="btn-primary">
            📊 Generate Data
          </Link>
          <Link to="/new" className="btn-secondary">
            ➕ New Template
          </Link>
          <Link to="/edit" className="btn-secondary">
            ✏️ Edit Templates
          </Link>
        </div>

        {/* Control Form */}
        <div className="card mb-8">
          <h2 className="text-2xl font-semibold mb-4">Start Data Generation</h2>
          
          <form onSubmit={handleStart} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
              {/* Template Selection */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Select Template
                </label>
                <select
                  value={selectedTemplate}
                  onChange={(e) => setSelectedTemplate(e.target.value)}
                  className="select-field"
                  disabled={isGenerating}
                >
                  <option value="">Choose a template...</option>
                  {templates.map((template) => (
                    <option key={template.name} value={template.name}>
                      {template.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Topic Input */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Topic <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., userCreated"
                  className="input-field"
                  disabled={isGenerating}
                />
                <p className="text-xs text-gray-500 mt-1">
                  STOMP topic name
                </p>
              </div>

              {/* Title Input */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., production"
                  className="input-field"
                  disabled={isGenerating}
                />
                <p className="text-xs text-gray-500 mt-1">
                  Environment/stream ID
                </p>
              </div>

              {/* Limit */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Number of Items
                </label>
                <input
                  type="number"
                  value={limit}
                  onChange={(e) => setLimit(parseInt(e.target.value) || 0)}
                  min="1"
                  max="1000"
                  className="input-field"
                  disabled={isGenerating}
                />
              </div>

              {/* Interval */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Interval (ms)
                </label>
                <input
                  type="number"
                  value={interval}
                  onChange={(e) => setInterval(parseInt(e.target.value) || 0)}
                  min="100"
                  max="10000"
                  step="100"
                  className="input-field"
                  disabled={isGenerating}
                />
              </div>
            </div>

            {/* Control Buttons */}
            <div className="flex space-x-4">
              {!isGenerating ? (
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={connectionStatus !== 'connected'}
                >
                  🚀 Start Generation
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStop}
                  className="btn-danger"
                >
                  ⏹️ Stop Generation
                </button>
              )}
              
              <button
                type="button"
                onClick={handleClear}
                className="btn-secondary"
                disabled={receivedData.length === 0}
              >
                🗑️ Clear Data
              </button>
            </div>
          </form>

          {/* Template Preview */}
          {selectedTemplate && templates.length > 0 && (
            <div className="mt-6 p-4 bg-gray-100 rounded-lg">
              <h3 className="text-sm font-medium text-gray-700 mb-2">Template Preview:</h3>
              <pre className="text-xs text-gray-600 overflow-x-auto">
                {JSON.stringify(
                  templates.find(t => t.name === selectedTemplate)?.content || {},
                  null,
                  2
                )}
              </pre>
            </div>
          )}
        </div>

        {/* Data Display */}
        {receivedData.length > 0 && (
          <div>
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-2xl font-semibold">
                Received Data ({receivedData.length} items)
              </h2>
              {isGenerating && (
                <div className="flex items-center space-x-2">
                  <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
                  <span className="text-sm text-gray-600">Generating...</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
              {receivedData.slice().reverse().map((item, index) => {
                const { _count, _total, _timestamp, ...data } = item;
                return (
                  <Block
                    key={_timestamp || index}
                    data={data}
                    count={_count}
                    total={_total}
                    className="h-fit"
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Empty State */}
        {receivedData.length === 0 && !isGenerating && (
          <div className="text-center py-12">
            <div className="text-6xl mb-4">📊</div>
            <h3 className="text-xl font-medium text-gray-600 mb-2">
              No data yet
            </h3>
            <p className="text-gray-500">
              Select a template and click "Start Generation" to begin receiving data
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Input; 