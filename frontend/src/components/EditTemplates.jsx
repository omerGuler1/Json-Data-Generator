import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import socketManager from '../utils/clientSocket';

const EditTemplates = () => {
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState('disconnected');
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  useEffect(() => {
    // Set up event listeners first
    const handleConnected = () => {
      setConnectionStatus('connected');
      setLoading(false);
      // Request templates after connection is established
      socketManager.requestTemplates();
    };

    const handleDisconnected = () => {
      setConnectionStatus('disconnected');
      setLoading(false);
    };

    const handleTemplates = (data) => {
      console.log('📋 Templates received in EditTemplates:', data.templates);
      setTemplates(data.templates || []);
      setLoading(false);
    };

    const handleSuccess = (data) => {
      showNotification(data.message, 'success');
      setConfirmDelete(null);
    };

    const handleError = (data) => {
      showNotification(data.message, 'error');
      setConfirmDelete(null);
    };

    // Set initial connection status and loading state
    setConnectionStatus(socketManager.isConnected ? 'connected' : 'disconnected');
    setLoading(!socketManager.isConnected);

    // Set up event listeners
    socketManager.on('connected', handleConnected);
    socketManager.on('disconnected', handleDisconnected);
    socketManager.on('templates', handleTemplates);
    socketManager.on('success', handleSuccess);
    socketManager.on('error', handleError);

    // Connect to WebSocket only if not already connected or connecting
    if (!socketManager.isConnected && !socketManager.isConnecting) {
      socketManager.connect();
    } else if (socketManager.isConnected) {
      // If already connected, request templates immediately
      socketManager.requestTemplates();
      setLoading(false);
    }

    return () => {
      socketManager.off('connected', handleConnected);
      socketManager.off('disconnected', handleDisconnected);
      socketManager.off('templates', handleTemplates);
      socketManager.off('success', handleSuccess);
      socketManager.off('error', handleError);
    };
  }, []); // Empty dependency array - only run once

  const showNotification = (message, type) => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3000);
  };

  const handleDeleteTemplate = (templateName) => {
    const success = socketManager.deleteTemplate(templateName);
    if (!success) {
      showNotification('Failed to delete template. Please check connection.', 'error');
    }
  };

  const getFieldTypeColor = (type) => {
    switch (type) {
      case 'string':
        return 'bg-blue-100 text-blue-700';
      case 'number':
        return 'bg-green-100 text-green-700';
      case 'boolean':
        return 'bg-purple-100 text-purple-700';
      case 'array':
        return 'bg-orange-100 text-orange-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  const getConnectionStatusColor = () => {
    switch (connectionStatus) {
      case 'connected': return 'bg-green-400';
      case 'disconnected': return 'bg-red-400';
      default: return 'bg-yellow-400';
    }
  };

  const formatTemplateForDisplay = (content) => {
    return Object.entries(content || {}).map(([key, config]) => ({
      name: key,
      type: config.type || 'unknown',
      random: config.random !== false,
      value: config.value,
      // Array-specific properties
      elementType: config.elementType,
      length: config.length,
      elementConfig: config.elementConfig,
      nestedConfig: config.nestedConfig
    }));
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

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold mb-4">Confirm Delete</h3>
            <p className="text-gray-600 mb-6">
              Are you sure you want to delete the template "{confirmDelete}"? This action cannot be undone.
            </p>
            <div className="flex space-x-4">
              <button
                onClick={() => {
                  handleDeleteTemplate(confirmDelete);
                }}
                className="btn-danger flex-1"
              >
                Delete
              </button>
              <button
                onClick={() => setConfirmDelete(null)}
                className="btn-secondary flex-1"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-800 mb-2">
            Manage Templates
          </h1>
          <p className="text-gray-600">
            View, edit, and delete your JSON data templates
          </p>
          
          {/* Connection Status */}
          <div className="flex items-center justify-center mt-4 space-x-2">
            <div className={`w-3 h-3 rounded-full ${getConnectionStatusColor()}`}></div>
            <span className="text-sm text-gray-600 capitalize">{connectionStatus}</span>
          </div>
        </div>

        {/* Navigation */}
        <div className="flex justify-center space-x-4 mb-8">
          <Link to="/" className="btn-secondary">
            📊 Generate Data
          </Link>
          <Link to="/new" className="btn-secondary">
            ➕ New Template
          </Link>
          <Link to="/edit" className="btn-primary">
            ✏️ Edit Templates
          </Link>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="text-center py-12">
            <div className="animate-spin w-8 h-8 border-4 border-primary-600 border-t-transparent rounded-full mx-auto mb-4"></div>
            <p className="text-gray-600">Loading templates...</p>
          </div>
        )}

        {/* Templates List */}
        {!loading && (
          <div>
            {templates.length > 0 ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {templates.map((template) => {
                  const fields = formatTemplateForDisplay(template.content);
                  return (
                    <div key={template.name} className="card">
                      {/* Template Header */}
                      <div className="flex justify-between items-start mb-4">
                        <div>
                          <h3 className="text-xl font-semibold text-gray-800">
                            {template.name}
                          </h3>
                          <p className="text-sm text-gray-600">
                            {fields.length} field{fields.length !== 1 ? 's' : ''}
                          </p>
                        </div>
                        <div className="flex space-x-2">
                          <button
                            onClick={() => setSelectedTemplate(
                              selectedTemplate === template.name ? null : template.name
                            )}
                            className="btn-secondary text-sm"
                          >
                            {selectedTemplate === template.name ? '👁️ Hide' : '👁️ View'}
                          </button>
                          <button
                            onClick={() => setConfirmDelete(template.name)}
                            className="btn-danger text-sm"
                          >
                            🗑️ Delete
                          </button>
                        </div>
                      </div>

                      {/* Fields Summary */}
                      <div className="space-y-2 mb-4">
                        {fields.slice(0, 3).map((field, index) => (
                          <div key={index} className="flex items-center justify-between p-2 bg-gray-50 rounded">
                            <span className="font-medium text-sm">{field.name}</span>
                            <div className="flex items-center space-x-2">
                              <span className={`px-2 py-1 rounded text-xs ${getFieldTypeColor(field.type)}`}>
                                {field.type}
                              </span>
                              <span className={`px-2 py-1 rounded text-xs ${
                                field.random ? 'bg-yellow-100 text-yellow-700' : 'bg-gray-100 text-gray-700'
                              }`}>
                                {field.random ? 'random' : 'fixed'}
                              </span>
                            </div>
                          </div>
                        ))}
                        
                        {fields.length > 3 && (
                          <div className="text-sm text-gray-500 text-center py-2">
                            ... and {fields.length - 3} more field{fields.length - 3 !== 1 ? 's' : ''}
                          </div>
                        )}
                      </div>

                      {/* Expanded View */}
                      {selectedTemplate === template.name && (
                        <div className="border-t border-gray-200 pt-4 animate-fade-in">
                          <h4 className="font-medium text-gray-700 mb-3">Complete Structure:</h4>
                          
                          {/* All Fields */}
                          <div className="space-y-2 mb-4">
                            {fields.map((field, index) => (
                              <div key={index} className="flex items-start justify-between p-3 bg-gray-50 rounded">
                                <div className="flex-1">
                                  <div className="font-medium text-sm">{field.name}</div>
                                  {!field.random && field.value && (
                                    <div className="text-xs text-gray-600 mt-1">
                                      Fixed value: <span className="font-mono">{field.value}</span>
                                    </div>
                                  )}
                                  {field.type === 'array' && (
                                    <div className="text-xs text-gray-600 mt-1 space-y-1">
                                      <div>Elements: <span className="font-mono">{field.elementType}</span></div>
                                      <div>Length: <span className="font-mono">
                                        {typeof field.length === 'number' 
                                          ? field.length 
                                          : `${field.length?.min || 1}-${field.length?.max || 5}`}
                                      </span></div>
                                      {field.elementType === 'array' && field.nestedConfig && (
                                        <div>Nested: <span className="font-mono">{field.nestedConfig.elementType}</span></div>
                                      )}
                                    </div>
                                  )}
                                </div>
                                <div className="flex flex-col items-end space-y-1">
                                  <span className={`px-2 py-1 rounded text-xs ${getFieldTypeColor(field.type)}`}>
                                    {field.type}
                                  </span>
                                  <span className={`px-2 py-1 rounded text-xs ${
                                    field.random ? 'bg-yellow-100 text-yellow-700' : 'bg-gray-100 text-gray-700'
                                  }`}>
                                    {field.random ? 'random' : 'fixed'}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>

                          {/* Raw JSON */}
                          <details>
                            <summary className="text-xs text-gray-500 cursor-pointer hover:text-gray-700 mb-2">
                              View Raw JSON Structure
                            </summary>
                            <pre className="p-3 bg-gray-100 rounded text-xs overflow-x-auto">
                              {JSON.stringify(template.content, null, 2)}
                            </pre>
                          </details>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-12">
                <div className="text-6xl mb-4">📝</div>
                <h3 className="text-xl font-medium text-gray-600 mb-2">
                  No templates found
                </h3>
                <p className="text-gray-500 mb-6">
                  Create your first template to get started with data generation
                </p>
                <Link to="/new" className="btn-primary">
                  ➕ Create First Template
                </Link>
              </div>
            )}
          </div>
        )}

        {/* Action Bar */}
        {!loading && templates.length > 0 && (
          <div className="mt-8 text-center">
            <Link to="/new" className="btn-primary">
              ➕ Create New Template
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};

export default EditTemplates; 