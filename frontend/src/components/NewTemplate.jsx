import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import socketManager from '../utils/clientSocket';

const NewTemplate = () => {
  const [templateName, setTemplateName] = useState('');
  const [fields, setFields] = useState([]);
  const [notification, setNotification] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState('disconnected');
  const navigate = useNavigate();

  useEffect(() => {
    // Connect to WebSocket only if not already connected or connecting
    if (!socketManager.isConnected && !socketManager.isConnecting) {
      socketManager.connect();
    }

    // Set up event listeners
    const handleConnected = () => {
      setConnectionStatus('connected');
    };

    const handleDisconnected = () => {
      setConnectionStatus('disconnected');
    };

    const handleSuccess = (data) => {
      showNotification(data.message, 'success');
      setTimeout(() => {
        navigate('/edit');
      }, 1500);
    };

    const handleError = (data) => {
      showNotification(data.message, 'error');
    };

    // Set initial connection status
    setConnectionStatus(socketManager.isConnected ? 'connected' : 'disconnected');

    socketManager.on('connected', handleConnected);
    socketManager.on('disconnected', handleDisconnected);
    socketManager.on('success', handleSuccess);
    socketManager.on('error', handleError);

    return () => {
      socketManager.off('connected', handleConnected);
      socketManager.off('disconnected', handleDisconnected);
      socketManager.off('success', handleSuccess);
      socketManager.off('error', handleError);
    };
  }, []); // Empty dependency array - only run once

  const showNotification = (message, type) => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3000);
  };

  const addField = () => {
    setFields([...fields, {
      id: Date.now(),
      name: '',
      type: 'string',
      random: true,
      value: '',
      // Number-specific configuration
      numberConfig: { min: 1, max: 100 },
      // Array-specific properties for unlimited depth
      elementType: 'string',
      length: { min: 1, max: 5 },
      lengthType: 'range', // 'range' or 'fixed'
      fixedLength: 3,
      elementConfig: { min: 1, max: 100 },
      nestedConfig: null, // Will be set when elementType is 'array'
      nestingDepth: 0,
      // Object configuration
      objectConfig: {
        objectSchema: {
          id: { type: 'number', random: true },
          name: { type: 'string', random: true }
        }
      },
      // Mixed type configuration
      mixedConfig: {
        mixedTypes: ['string', 'number', 'boolean'],
        typeConfigs: {
          string: {},
          number: { min: 1, max: 100 },
          boolean: {},
          array: { elementType: 'string', length: { min: 1, max: 3 } },
          object: { objectSchema: { key: { type: 'string', random: true } } }
        }
      }
    }]);
  };

  // Create nested configuration structure
  const createNestedConfig = (depth = 1) => ({
    elementType: 'string',
    length: { min: 1, max: 3 },
    lengthType: 'range',
    fixedLength: 2,
    elementConfig: { min: 1, max: 100 },
    nestedConfig: null,
    nestingDepth: depth,
    objectConfig: {
      objectSchema: {
        id: { type: 'number', random: true },
        value: { type: 'string', random: true }
      }
    },
    mixedConfig: {
      mixedTypes: ['string', 'number'],
      typeConfigs: {
        string: {},
        number: { min: 1, max: 100 },
        boolean: {},
        array: { elementType: 'string', length: { min: 1, max: 3 } },
        object: { objectSchema: { key: { type: 'string', random: true } } }
      }
    }
  });

  // Add nesting level to array configuration
  const addNestingLevel = (fieldId, configPath = []) => {
    setFields(fields.map(field => {
      if (field.id === fieldId) {
        // Deep clone the entire field to avoid mutation
        let updatedField = JSON.parse(JSON.stringify(field));
        
        // Navigate to the correct nested level, creating intermediate objects if needed
        let currentConfig = updatedField;
        for (let i = 0; i < configPath.length; i++) {
          const path = configPath[i];
          
          // If the path doesn't exist or is null, we need to stop here
          // and add the nested config at the current level
          if (!currentConfig[path]) {
            if (currentConfig.elementType === 'array') {
              currentConfig.nestedConfig = createNestedConfig(i + 1);
            }
            break;
          }
          
          currentConfig = currentConfig[path];
        }
        
        // If we successfully navigated the full path, add nested config
        if (configPath.length === 0 || currentConfig !== updatedField) {
          if (currentConfig && currentConfig.elementType === 'array' && !currentConfig.nestedConfig) {
            currentConfig.nestedConfig = createNestedConfig(configPath.length + 1);
          }
        }
        
        return updatedField;
      }
      return field;
    }));
  };

  // Remove nesting level
  const removeNestingLevel = (fieldId, configPath = []) => {
    setFields(fields.map(field => {
      if (field.id === fieldId) {
        // Deep clone the entire field to avoid mutation
        let updatedField = JSON.parse(JSON.stringify(field));
        
        // Navigate to the parent of the config to remove
        let parentConfig = updatedField;
        
        // Navigate to the parent level (all path except the last element)
        for (let i = 0; i < configPath.length - 1; i++) {
          const path = configPath[i];
          if (parentConfig[path]) {
            parentConfig = parentConfig[path];
          } else {
            // Path doesn't exist, nothing to remove
            return field;
          }
        }
        
        // Remove the nested configuration
        if (configPath.length > 0) {
          const lastPath = configPath[configPath.length - 1];
          if (parentConfig[lastPath]) {
            parentConfig[lastPath] = null;
          }
        }
        
        return updatedField;
      }
      return field;
    }));
  };

  // Update nested configuration with proper deep cloning
  const updateNestedConfig = (fieldId, configPath, property, value) => {
    console.log(`Updating nested config for field ${fieldId}, path:`, configPath, `property ${property} to:`, value);
    
    setFields(fields.map(field => {
      if (field.id === fieldId) {
        // Deep clone the entire field to avoid mutation
        const updatedField = JSON.parse(JSON.stringify(field));
        
        // Navigate to the correct nested level
        let currentConfig = updatedField;
        for (let i = 0; i < configPath.length; i++) {
          const path = configPath[i];
          
          // Create the nested config if it doesn't exist
          if (!currentConfig[path]) {
            currentConfig[path] = createNestedConfig(i + 1);
          }
          
          currentConfig = currentConfig[path];
        }
        
        // Update the property safely
        if (currentConfig) {
          if (property === 'elementType') {
            currentConfig.elementType = value;
            
            // Reset and initialize dependent configurations when changing element types
            if (value !== 'array') {
              currentConfig.nestedConfig = null;
            }
            
            if (value === 'object') {
              currentConfig.objectConfig = {
                objectSchema: {
                  id: { type: 'number', random: true },
                  name: { type: 'string', random: true }
                }
              };
            }
            
            if (value === 'mixed') {
              currentConfig.mixedConfig = {
                mixedTypes: ['string', 'number', 'boolean'],
                typeWeights: {
                  string: 33,
                  number: 33,
                  boolean: 34
                },
                typeConfigs: {
                  string: {
                    pattern: 'text',
                    length: { min: 3, max: 15 }
                  },
                  number: { 
                    min: 1, 
                    max: 100, 
                    decimals: 0, 
                    allowNegative: false 
                  },
                  boolean: {
                    trueProbability: 50
                  },
                  array: {
                    elementType: 'string',
                    length: { min: 1, max: 3 },
                    elementConfig: {}
                  },
                  object: {
                    objectSchema: {
                      id: { type: 'number', random: true, min: 1, max: 1000 },
                      name: { type: 'string', random: true }
                    }
                  }
                }
              };
            }
          } else if (property === 'length' && typeof value === 'object') {
            currentConfig.length = { ...(currentConfig.length || {}), ...value };
          } else {
            currentConfig[property] = value;
          }
        }
        
        console.log('Updated nested config, field:', updatedField);
        return updatedField;
      }
      return field;
    }));
  };

  const removeField = (id) => {
    setFields(fields.filter(field => field.id !== id));
  };

  // Update field property
  const updateField = (fieldId, property, value) => {
    console.log(`Updating field ${fieldId}, property ${property} to:`, value);
    setFields(fields.map(field => {
      if (field.id === fieldId) {
        const updatedField = { ...field, [property]: value };
        
        // Reset dependent configurations when changing types
        if (property === 'elementType') {
          // Clear nested config when changing away from array
          if (value !== 'array') {
            updatedField.nestedConfig = null;
          }
          // Initialize object config when changing to object
          if (value === 'object' && !updatedField.objectConfig) {
            updatedField.objectConfig = {
              objectSchema: {
                id: { type: 'number', random: true },
                name: { type: 'string', random: true }
              }
            };
          }
          // Initialize mixed config when changing to mixed
          if (value === 'mixed' && !updatedField.mixedConfig) {
            updatedField.mixedConfig = {
              mixedTypes: ['string', 'number', 'boolean'],
              typeWeights: {
                string: 33,
                number: 33,
                boolean: 34
              },
              typeConfigs: {
                string: {
                  pattern: 'text',
                  length: { min: 3, max: 15 }
                },
                number: { 
                  min: 1, 
                  max: 100, 
                  decimals: 0, 
                  allowNegative: false 
                },
                boolean: {
                  trueProbability: 50
                },
                array: {
                  elementType: 'string',
                  length: { min: 1, max: 3 },
                  elementConfig: {}
                },
                object: {
                  objectSchema: {
                    id: { type: 'number', random: true, min: 1, max: 1000 },
                    name: { type: 'string', random: true }
                  }
                }
              }
            };
          }
        }
        
        console.log('Updated field:', updatedField);
        return updatedField;
      }
      return field;
    }));
  };

  const generateSampleData = () => {
    const template = {};
    
    // Recursive function to build nested array configuration
    const buildNestedConfig = (config) => {
      const result = {
        elementType: config.elementType,
        length: config.lengthType === 'fixed' 
          ? parseInt(config.fixedLength) || 1
          : {
              min: parseInt(config.length?.min) || 1,
              max: parseInt(config.length?.max) || 5
            }
      };

      // Add element configuration for numbers
      if (config.elementType === 'number') {
        result.elementConfig = {
          min: parseInt(config.elementConfig?.min) || 1,
          max: parseInt(config.elementConfig?.max) || 100
        };
      }

      // Add object configuration
      if (config.elementType === 'object') {
        result.objectConfig = {
          objectSchema: config.objectConfig?.objectSchema || {
            id: { type: 'number', random: true },
            name: { type: 'string', random: true }
          }
        };
      }

      // Add mixed type configuration
      if (config.elementType === 'mixed') {
        result.mixedConfig = {
          mixedTypes: config.mixedConfig?.mixedTypes || ['string', 'number', 'boolean'],
          typeConfigs: config.mixedConfig?.typeConfigs || {
            string: {},
            number: { min: 1, max: 100 },
            boolean: {}
          }
        };
      }

      // Recursively build nested configuration
      if (config.elementType === 'array' && config.nestedConfig) {
        result.nestedConfig = buildNestedConfig(config.nestedConfig);
      }

      return result;
    };

    fields.forEach(field => {
      if (field.name.trim()) {
        const fieldConfig = {
          type: field.type,
          random: field.random,
          ...(field.value && !field.random ? { value: field.value } : {})
        };

        // Add number configuration for random number fields
        if (field.type === 'number' && field.random && field.numberConfig) {
          fieldConfig.min = field.numberConfig.min;
          fieldConfig.max = field.numberConfig.max;
        }

        // Build array configuration recursively
        if (field.type === 'array') {
          Object.assign(fieldConfig, buildNestedConfig(field));
        }

        // Add object configuration for top-level objects
        if (field.type === 'object') {
          fieldConfig.objectSchema = field.objectConfig?.objectSchema || {
            id: { type: 'number', random: true },
            name: { type: 'string', random: true }
          };
        }

        template[field.name] = fieldConfig;
      }
    });
    
    return template;
  };

  const handleSave = (e) => {
    e.preventDefault();

    // Validation
    if (!templateName.trim()) {
      showNotification('Please enter a template name', 'error');
      return;
    }

    if (fields.length === 0) {
      showNotification('Please add at least one field', 'error');
      return;
    }

    // Check for duplicate or empty field names
    const fieldNames = fields.map(f => f.name.trim()).filter(Boolean);
    if (fieldNames.length !== new Set(fieldNames).size) {
      showNotification('Field names must be unique', 'error');
      return;
    }

    if (fieldNames.length !== fields.length) {
      showNotification('All fields must have names', 'error');
      return;
    }

    // Validate fixed values
    for (const field of fields) {
      if (!field.random && !field.value.trim()) {
        showNotification(`Field "${field.name}" needs a fixed value`, 'error');
        return;
      }
    }

    const template = generateSampleData();
    const success = socketManager.saveTemplate(templateName.trim(), template);
    
    if (!success) {
      showNotification('Failed to save template. Please check connection.', 'error');
    }
  };

  const getConnectionStatusColor = () => {
    switch (connectionStatus) {
      case 'connected': return 'bg-green-400';
      case 'disconnected': return 'bg-red-400';
      default: return 'bg-yellow-400';
    }
  };

  const previewTemplate = () => {
    try {
      return JSON.stringify(generateSampleData(), null, 2);
    } catch {
      return 'Invalid template structure';
    }
  };

  // Helper function to safely get nested config values
  const getNestedConfigValue = (field, configPath, property, defaultValue) => {
    let current = field;
    for (const path of configPath) {
      if (!current || !current[path]) return defaultValue;
      current = current[path];
    }
    return current[property] !== undefined ? current[property] : defaultValue;
  };

  // Render nested array configuration recursively
  const renderNestedArrayConfig = (config, fieldId, configPath = [], schemaPath = [], depth = 0) => {
    console.log('renderNestedArrayConfig - config:', config, 'configPath:', configPath);
    
    // Safety checks
    if (!config || depth > 5) return null;
    
    // Find the current field to get the most up-to-date values
    const currentField = fields.find(f => f.id === fieldId);
    if (!currentField) return null;
    
    // Get the actual current config from the field state
    let actualConfig = currentField;
    for (const path of configPath) {
      if (!actualConfig || !actualConfig[path]) {
        console.log('Config path not found:', configPath);
        return null;
      }
      actualConfig = actualConfig[path];
    }
    
    // Use the actual current config values
    const actualElementType = actualConfig.elementType || 'string';
    const actualLengthType = actualConfig.lengthType || 'range';
    const actualLength = actualConfig.length || { min: 1, max: 5 };
    const actualFixedLength = actualConfig.fixedLength || 2;
    const actualElementConfig = actualConfig.elementConfig || { min: 1, max: 100 };
    const actualObjectConfig = actualConfig.objectConfig || { objectSchema: {} };
    const actualMixedConfig = actualConfig.mixedConfig || {
      mixedTypes: ['string', 'number', 'boolean'],
      typeConfigs: {
        string: {},
        number: { min: 1, max: 100 },
        boolean: {}
      }
    };
    
    console.log('Actual element type from field state:', actualElementType);

    const isArray = actualElementType === 'array';
    
    return (
      <div className={`p-3 rounded border ${
        depth === 0 ? 'bg-blue-50 border-blue-200' :
        depth === 1 ? 'bg-indigo-50 border-indigo-200' :
        depth === 2 ? 'bg-purple-50 border-purple-200' :
        depth === 3 ? 'bg-pink-50 border-pink-200' :
        'bg-gray-50 border-gray-200'
      }`}>
        <div className="flex justify-between items-center mb-3">
          <h6 className={`text-sm font-medium ${
            depth === 0 ? 'text-blue-800' :
            depth === 1 ? 'text-indigo-800' :
            depth === 2 ? 'text-purple-800' :
            depth === 3 ? 'text-pink-800' :
            'text-gray-800'
          }`}>
            {depth === 0 ? 'Array Configuration' : `Nested Level ${depth}`}
          </h6>
          {depth > 0 && (
            <button
              type="button"
              onClick={() => removeNestingLevel(fieldId, configPath)}
              className="text-xs text-red-600 hover:text-red-800"
            >
              ✕ Remove Level
            </button>
          )}
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          {/* Element Type */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Element Type
            </label>
            <select
              value={actualElementType}
              onChange={(e) => {
                console.log('Changing element type to:', e.target.value);
                if (configPath.length === 0) {
                  updateField(fieldId, 'elementType', e.target.value);
                } else if (configPath.includes('objectSchema')) {
                  // Handle object array config updates
                  updateObjectArrayConfig(fieldId, configPath, 'elementType', e.target.value);
                } else {
                  updateNestedConfig(fieldId, configPath, 'elementType', e.target.value);
                }
              }}
              className="select-field text-sm"
            >
              <option value="string">String</option>
              <option value="number">Number</option>
              <option value="boolean">Boolean</option>
              <option value="array">Array (nested)</option>
              <option value="object">Object</option>
              <option value="mixed">Mixed Types</option>
            </select>
          </div>

          {/* Length Type */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Array Length
            </label>
            <select
              value={actualLengthType}
              onChange={(e) => {
                if (configPath.length === 0) {
                  updateField(fieldId, 'lengthType', e.target.value);
                } else if (configPath.includes('objectSchema')) {
                  updateObjectArrayConfig(fieldId, configPath, 'lengthType', e.target.value);
                } else {
                  updateNestedConfig(fieldId, configPath, 'lengthType', e.target.value);
                }
              }}
              className="select-field text-sm"
            >
              <option value="range">Random Range</option>
              <option value="fixed">Fixed Length</option>
            </select>
          </div>
        </div>

        {/* Length Configuration */}
        {actualLengthType === 'fixed' ? (
          <div className="mb-4">
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Fixed Length
            </label>
            <input
              type="number"
              value={actualFixedLength}
              onChange={(e) => {
                if (configPath.length === 0) {
                  updateField(fieldId, 'fixedLength', e.target.value);
                } else if (configPath.includes('objectSchema')) {
                  updateObjectArrayConfig(fieldId, configPath, 'fixedLength', e.target.value);
                } else {
                  updateNestedConfig(fieldId, configPath, 'fixedLength', e.target.value);
                }
              }}
              min="1"
              max="20"
              className="input-field text-sm w-24"
            />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 mb-4">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Min Length
              </label>
              <input
                type="number"
                value={actualLength.min}
                onChange={(e) => {
                  if (configPath.length === 0) {
                    updateField(fieldId, 'length', {...actualLength, min: e.target.value});
                  } else if (configPath.includes('objectSchema')) {
                    updateObjectArrayConfig(fieldId, configPath, 'length', {...actualLength, min: e.target.value});
                  } else {
                    updateNestedConfig(fieldId, configPath, 'length', {...actualLength, min: e.target.value});
                  }
                }}
                min="1"
                max="20"
                className="input-field text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Max Length
              </label>
              <input
                type="number"
                value={actualLength.max}
                onChange={(e) => {
                  if (configPath.length === 0) {
                    updateField(fieldId, 'length', {...actualLength, max: e.target.value});
                  } else if (configPath.includes('objectSchema')) {
                    updateObjectArrayConfig(fieldId, configPath, 'length', {...actualLength, max: e.target.value});
                  } else {
                    updateNestedConfig(fieldId, configPath, 'length', {...actualLength, max: e.target.value});
                  }
                }}
                min="1"
                max="20"
                className="input-field text-sm"
              />
            </div>
          </div>
        )}

        {/* Number Element Configuration */}
        {actualElementType === 'number' && (
          <div className="grid grid-cols-2 gap-2 mb-4">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Number Min
              </label>
              <input
                type="number"
                value={actualElementConfig.min}
                onChange={(e) => {
                  const newConfig = {...actualElementConfig, min: e.target.value};
                  if (configPath.length === 0) {
                    updateField(fieldId, 'elementConfig', newConfig);
                  } else if (configPath.includes('objectSchema')) {
                    updateObjectArrayConfig(fieldId, configPath, 'elementConfig', newConfig);
                  } else {
                    updateNestedConfig(fieldId, configPath, 'elementConfig', newConfig);
                  }
                }}
                className="input-field text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Number Max
              </label>
              <input
                type="number"
                value={actualElementConfig.max}
                onChange={(e) => {
                  const newConfig = {...actualElementConfig, max: e.target.value};
                  if (configPath.length === 0) {
                    updateField(fieldId, 'elementConfig', newConfig);
                  } else if (configPath.includes('objectSchema')) {
                    updateObjectArrayConfig(fieldId, configPath, 'elementConfig', newConfig);
                  } else {
                    updateNestedConfig(fieldId, configPath, 'elementConfig', newConfig);
                  }
                }}
                className="input-field text-sm"
              />
            </div>
          </div>
        )}

        {/* Object Element Configuration */}
        {actualElementType === 'object' && (
          <div className="mb-4">
            <h6 className="text-sm font-medium text-green-800 mb-3">Object Schema Configuration</h6>
            <div className="text-xs text-gray-600 mb-3">
              Define the structure of objects in this array. You can create complex nested schemas with unlimited depth.
            </div>
            
            {renderObjectSchemaEditor(
              actualObjectConfig.objectSchema,
              fieldId,
              [...configPath, 'objectConfig'],
              [],
              0
            )}
          </div>
        )}

        {/* Mixed Type Configuration */}
        {actualElementType === 'mixed' && (
          <div className="mb-4 p-4 bg-yellow-50 rounded-lg border border-yellow-200">
            <h6 className="text-sm font-medium text-yellow-800 mb-3 flex items-center">
              <span className="mr-2"></span>
              Advanced Mixed Types Configuration
            </h6>
            <div className="text-xs text-gray-600 mb-4">
              Configure sophisticated mixed type arrays with custom weights, patterns, and advanced type-specific settings
            </div>
            
            {/* Quick Templates */}
            <div className="mb-4 p-3 bg-blue-50 rounded border border-blue-200">
              <h7 className="text-xs font-medium text-blue-800 mb-2 block">Quick Templates</h7>
              <div className="flex flex-wrap gap-2">
                {[
                  { name: 'ID Types', types: ['string', 'number'], weights: [60, 40], configs: { string: { pattern: 'alphanumeric', length: { min: 4, max: 12 } }, number: { min: 1000, max: 999999 } } },
                  { name: 'User Input', types: ['string', 'number', 'boolean'], weights: [50, 30, 20], configs: { string: { pattern: 'text', maxLength: 50 } } },
                  { name: 'API Response', types: ['string', 'number', 'boolean', 'object'], weights: [40, 30, 15, 15], configs: {} },
                  { name: 'Measurements', types: ['number'], weights: [100], configs: { number: { min: 0, max: 1000, decimals: 2 } } }
                ].map(template => (
                  <button
                    key={template.name}
                    type="button"
                    onClick={() => {
                      const newMixedConfig = {
                        ...actualMixedConfig,
                        mixedTypes: template.types,
                        typeWeights: template.weights.reduce((acc, weight, idx) => {
                          acc[template.types[idx]] = weight;
                          return acc;
                        }, {}),
                        typeConfigs: {
                          ...actualMixedConfig.typeConfigs,
                          ...template.configs
                        }
                      };
                      
                      if (configPath.length === 0) {
                        updateField(fieldId, 'mixedConfig', newMixedConfig);
                      } else if (configPath.includes('objectSchema')) {
                        updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newMixedConfig);
                      } else {
                        updateNestedConfig(fieldId, configPath, 'mixedConfig', newMixedConfig);
                      }
                    }}
                    className="px-2 py-1 text-xs bg-blue-100 hover:bg-blue-200 text-blue-700 rounded transition-colors"
                  >
                    {template.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Type Selection with Weights */}
            <div className="space-y-3 mb-4">
              <h7 className="text-xs font-medium text-gray-700 block">Types & Probability Weights</h7>
              {['string', 'number', 'boolean', 'array', 'object'].map(type => {
                const isSelected = (actualMixedConfig.mixedTypes || []).includes(type);
                const weight = actualMixedConfig.typeWeights?.[type] || 20;
                
                return (
                  <div key={type} className="flex items-center space-x-3 p-2 bg-white rounded border">
                    <label className="flex items-center space-x-2 flex-shrink-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(e) => {
                          const currentTypes = actualMixedConfig.mixedTypes || [];
                          const currentWeights = actualMixedConfig.typeWeights || {};
                          
                          let newTypes, newWeights;
                          if (e.target.checked) {
                            newTypes = [...currentTypes, type];
                            newWeights = { ...currentWeights, [type]: 20 };
                          } else {
                            newTypes = currentTypes.filter(t => t !== type);
                            newWeights = { ...currentWeights };
                            delete newWeights[type];
                          }
                          
                          const newMixedConfig = {
                            ...actualMixedConfig,
                            mixedTypes: newTypes,
                            typeWeights: newWeights
                          };
                          
                          if (configPath.length === 0) {
                            updateField(fieldId, 'mixedConfig', newMixedConfig);
                          } else if (configPath.includes('objectSchema')) {
                            updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newMixedConfig);
                          } else {
                            updateNestedConfig(fieldId, configPath, 'mixedConfig', newMixedConfig);
                          }
                        }}
                        className="rounded"
                      />
                      <span className={`capitalize px-2 py-1 rounded text-xs font-medium ${
                        type === 'string' ? 'bg-blue-100 text-blue-700' :
                        type === 'number' ? 'bg-green-100 text-green-700' :
                        type === 'boolean' ? 'bg-purple-100 text-purple-700' :
                        type === 'array' ? 'bg-orange-100 text-orange-700' :
                        type === 'object' ? 'bg-teal-100 text-teal-700' :
                        'bg-gray-100 text-gray-700'
                      }`}>
                        {type}
                      </span>
                    </label>
                    
                    {isSelected && (
                      <div className="flex items-center space-x-2 flex-grow">
                        <span className="text-xs text-gray-600 min-w-0">Weight:</span>
                        <input
                          type="range"
                          min="1"
                          max="100"
                          value={weight}
                          onChange={(e) => {
                            const newWeights = {
                              ...actualMixedConfig.typeWeights,
                              [type]: parseInt(e.target.value)
                            };
                            
                            const newMixedConfig = {
                              ...actualMixedConfig,
                              typeWeights: newWeights
                            };
                            
                            if (configPath.length === 0) {
                              updateField(fieldId, 'mixedConfig', newMixedConfig);
                            } else if (configPath.includes('objectSchema')) {
                              updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newMixedConfig);
                            } else {
                              updateNestedConfig(fieldId, configPath, 'mixedConfig', newMixedConfig);
                            }
                          }}
                          className="flex-grow h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                        />
                        <span className="text-xs font-medium text-gray-700 min-w-0 w-8 text-right">{weight}%</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Advanced Type Configurations */}
            {(actualMixedConfig.mixedTypes || []).map(selectedType => (
              <div key={selectedType} className="mb-4 p-3 bg-white rounded border border-gray-200">
                <h7 className={`text-xs font-medium mb-3 block ${
                  selectedType === 'string' ? 'text-blue-700' :
                  selectedType === 'number' ? 'text-green-700' :
                  selectedType === 'boolean' ? 'text-purple-700' :
                  selectedType === 'array' ? 'text-orange-700' :
                  selectedType === 'object' ? 'text-teal-700' :
                  'text-gray-700'
                }`}>
                  {selectedType.toUpperCase()} Configuration
                </h7>
                
                {/* String Type Configuration */}
                {selectedType === 'string' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-gray-600 mb-1">Pattern Type</label>
                        <select
                          value={actualMixedConfig.typeConfigs?.string?.pattern || 'text'}
                          onChange={(e) => {
                            const newConfig = {
                              ...actualMixedConfig,
                              typeConfigs: {
                                ...actualMixedConfig.typeConfigs,
                                string: {
                                  ...actualMixedConfig.typeConfigs?.string,
                                  pattern: e.target.value
                                }
                              }
                            };
                            
                            if (configPath.length === 0) {
                              updateField(fieldId, 'mixedConfig', newConfig);
                            } else if (configPath.includes('objectSchema')) {
                              updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                            } else {
                              updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                            }
                          }}
                          className="w-full text-xs border rounded px-2 py-1"
                        >
                          <option value="text">Natural Text</option>
                          <option value="alphanumeric">Alphanumeric</option>
                          <option value="email">Email-like</option>
                          <option value="url">URL-like</option>
                          <option value="uuid">UUID-like</option>
                          <option value="custom">Custom Values</option>
                        </select>
                      </div>
                      
                      <div>
                        <label className="block text-xs text-gray-600 mb-1">Length Range</label>
                        <div className="flex space-x-1">
                          <input
                            type="number"
                            min="1"
                            max="100"
                            value={actualMixedConfig.typeConfigs?.string?.length?.min || 3}
                            onChange={(e) => {
                              const newConfig = {
                                ...actualMixedConfig,
                                typeConfigs: {
                                  ...actualMixedConfig.typeConfigs,
                                  string: {
                                    ...actualMixedConfig.typeConfigs?.string,
                                    length: {
                                      ...actualMixedConfig.typeConfigs?.string?.length,
                                      min: parseInt(e.target.value)
                                    }
                                  }
                                }
                              };
                              
                              if (configPath.length === 0) {
                                updateField(fieldId, 'mixedConfig', newConfig);
                              } else if (configPath.includes('objectSchema')) {
                                updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                              } else {
                                updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                              }
                            }}
                            className="w-full text-xs border rounded px-1 py-1"
                            placeholder="Min"
                          />
                          <span className="text-xs text-gray-400 self-center">-</span>
                          <input
                            type="number"
                            min="1"
                            max="100"
                            value={actualMixedConfig.typeConfigs?.string?.length?.max || 15}
                            onChange={(e) => {
                              const newConfig = {
                                ...actualMixedConfig,
                                typeConfigs: {
                                  ...actualMixedConfig.typeConfigs,
                                  string: {
                                    ...actualMixedConfig.typeConfigs?.string,
                                    length: {
                                      ...actualMixedConfig.typeConfigs?.string?.length,
                                      max: parseInt(e.target.value)
                                    }
                                  }
                                }
                              };
                              
                              if (configPath.length === 0) {
                                updateField(fieldId, 'mixedConfig', newConfig);
                              } else if (configPath.includes('objectSchema')) {
                                updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                              } else {
                                updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                              }
                            }}
                            className="w-full text-xs border rounded px-1 py-1"
                            placeholder="Max"
                          />
                        </div>
                      </div>
                    </div>
                    
                    {/* Custom Values for Strings */}
                    {actualMixedConfig.typeConfigs?.string?.pattern === 'custom' && (
                      <div>
                        <label className="block text-xs text-gray-600 mb-1">Custom Values (comma-separated)</label>
                        <textarea
                          value={actualMixedConfig.typeConfigs?.string?.customValues?.join(', ') || ''}
                          onChange={(e) => {
                            const values = e.target.value.split(',').map(v => v.trim()).filter(v => v);
                            const newConfig = {
                              ...actualMixedConfig,
                              typeConfigs: {
                                ...actualMixedConfig.typeConfigs,
                                string: {
                                  ...actualMixedConfig.typeConfigs?.string,
                                  customValues: values
                                }
                              }
                            };
                            
                            if (configPath.length === 0) {
                              updateField(fieldId, 'mixedConfig', newConfig);
                            } else if (configPath.includes('objectSchema')) {
                              updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                            } else {
                              updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                            }
                          }}
                          className="w-full text-xs border rounded px-2 py-1 h-16 resize-none"
                          placeholder="apple, banana, cherry, dragon fruit"
                        />
                      </div>
                    )}
                  </div>
                )}
                
                {/* Number Type Configuration */}
                {selectedType === 'number' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs text-gray-600 mb-1">Min Value</label>
                        <input
                          type="number"
                          value={actualMixedConfig.typeConfigs?.number?.min || 1}
                          onChange={(e) => {
                            const newConfig = {
                              ...actualMixedConfig,
                              typeConfigs: {
                                ...actualMixedConfig.typeConfigs,
                                number: {
                                  ...actualMixedConfig.typeConfigs?.number,
                                  min: parseFloat(e.target.value)
                                }
                              }
                            };
                            
                            if (configPath.length === 0) {
                              updateField(fieldId, 'mixedConfig', newConfig);
                            } else if (configPath.includes('objectSchema')) {
                              updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                            } else {
                              updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                            }
                          }}
                          className="w-full text-xs border rounded px-2 py-1"
                        />
                      </div>
                      
                      <div>
                        <label className="block text-xs text-gray-600 mb-1">Max Value</label>
                        <input
                          type="number"
                          value={actualMixedConfig.typeConfigs?.number?.max || 100}
                          onChange={(e) => {
                            const newConfig = {
                              ...actualMixedConfig,
                              typeConfigs: {
                                ...actualMixedConfig.typeConfigs,
                                number: {
                                  ...actualMixedConfig.typeConfigs?.number,
                                  max: parseFloat(e.target.value)
                                }
                              }
                            };
                            
                            if (configPath.length === 0) {
                              updateField(fieldId, 'mixedConfig', newConfig);
                            } else if (configPath.includes('objectSchema')) {
                              updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                            } else {
                              updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                            }
                          }}
                          className="w-full text-xs border rounded px-2 py-1"
                        />
                      </div>
                      
                      <div>
                        <label className="block text-xs text-gray-600 mb-1">Decimal Places</label>
                        <select
                          value={actualMixedConfig.typeConfigs?.number?.decimals || 0}
                          onChange={(e) => {
                            const newConfig = {
                              ...actualMixedConfig,
                              typeConfigs: {
                                ...actualMixedConfig.typeConfigs,
                                number: {
                                  ...actualMixedConfig.typeConfigs?.number,
                                  decimals: parseInt(e.target.value)
                                }
                              }
                            };
                            
                            if (configPath.length === 0) {
                              updateField(fieldId, 'mixedConfig', newConfig);
                            } else if (configPath.includes('objectSchema')) {
                              updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                            } else {
                              updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                            }
                          }}
                          className="w-full text-xs border rounded px-2 py-1"
                        >
                          <option value={0}>Integer</option>
                          <option value={1}>1 decimal</option>
                          <option value={2}>2 decimals</option>
                          <option value={3}>3 decimals</option>
                        </select>
                      </div>
                    </div>
                    
                    <div className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        checked={actualMixedConfig.typeConfigs?.number?.allowNegative || false}
                        onChange={(e) => {
                          const newConfig = {
                            ...actualMixedConfig,
                            typeConfigs: {
                              ...actualMixedConfig.typeConfigs,
                              number: {
                                ...actualMixedConfig.typeConfigs?.number,
                                allowNegative: e.target.checked
                              }
                            }
                          };
                          
                          if (configPath.length === 0) {
                            updateField(fieldId, 'mixedConfig', newConfig);
                          } else if (configPath.includes('objectSchema')) {
                            updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                          } else {
                            updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                          }
                        }}
                        className="rounded"
                      />
                      <label className="text-xs text-gray-600">Allow negative values</label>
                    </div>
                  </div>
                )}
                
                {/* Boolean Type Configuration */}
                {selectedType === 'boolean' && (
                  <div>
                    <label className="block text-xs text-gray-600 mb-2">True Probability</label>
                    <div className="flex items-center space-x-3">
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={actualMixedConfig.typeConfigs?.boolean?.trueProbability || 50}
                        onChange={(e) => {
                          const newConfig = {
                            ...actualMixedConfig,
                            typeConfigs: {
                              ...actualMixedConfig.typeConfigs,
                              boolean: {
                                ...actualMixedConfig.typeConfigs?.boolean,
                                trueProbability: parseInt(e.target.value)
                              }
                            }
                          };
                          
                          if (configPath.length === 0) {
                            updateField(fieldId, 'mixedConfig', newConfig);
                          } else if (configPath.includes('objectSchema')) {
                            updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                          } else {
                            updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                          }
                        }}
                        className="flex-grow h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                      />
                      <span className="text-xs font-medium text-gray-700 min-w-0 w-12 text-right">
                        {actualMixedConfig.typeConfigs?.boolean?.trueProbability || 50}%
                      </span>
                    </div>
                    <div className="text-xs text-gray-500 mt-1">
                      {100 - (actualMixedConfig.typeConfigs?.boolean?.trueProbability || 50)}% chance of false
                    </div>
                  </div>
                )}
                
                {/* Array/Object configs would use existing nested config UI */}
                {selectedType === 'array' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-gray-600 mb-1">Element Type</label>
                        <select
                          value={actualMixedConfig.typeConfigs?.array?.elementType || 'string'}
                          onChange={(e) => {
                            const newConfig = {
                              ...actualMixedConfig,
                              typeConfigs: {
                                ...actualMixedConfig.typeConfigs,
                                array: {
                                  ...actualMixedConfig.typeConfigs?.array,
                                  elementType: e.target.value
                                }
                              }
                            };
                            
                            if (configPath.length === 0) {
                              updateField(fieldId, 'mixedConfig', newConfig);
                            } else if (configPath.includes('objectSchema')) {
                              updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                            } else {
                              updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                            }
                          }}
                          className="w-full text-xs border rounded px-2 py-1"
                        >
                          <option value="string">String</option>
                          <option value="number">Number</option>
                          <option value="boolean">Boolean</option>
                          <option value="array">Array (nested)</option>
                          <option value="object">Object</option>
                        </select>
                      </div>
                      
                      <div>
                        <label className="block text-xs text-gray-600 mb-1">Array Length</label>
                        <div className="flex space-x-1">
                          <input
                            type="number"
                            min="1"
                            max="50"
                            value={actualMixedConfig.typeConfigs?.array?.length?.min || 1}
                            onChange={(e) => {
                              const newConfig = {
                                ...actualMixedConfig,
                                typeConfigs: {
                                  ...actualMixedConfig.typeConfigs,
                                  array: {
                                    ...actualMixedConfig.typeConfigs?.array,
                                    length: {
                                      ...actualMixedConfig.typeConfigs?.array?.length,
                                      min: parseInt(e.target.value)
                                    }
                                  }
                                }
                              };
                              
                              if (configPath.length === 0) {
                                updateField(fieldId, 'mixedConfig', newConfig);
                              } else if (configPath.includes('objectSchema')) {
                                updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                              } else {
                                updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                              }
                            }}
                            className="w-full text-xs border rounded px-1 py-1"
                            placeholder="Min"
                          />
                          <span className="text-xs text-gray-400 self-center">-</span>
                          <input
                            type="number"
                            min="1"
                            max="50"
                            value={actualMixedConfig.typeConfigs?.array?.length?.max || 5}
                            onChange={(e) => {
                              const newConfig = {
                                ...actualMixedConfig,
                                typeConfigs: {
                                  ...actualMixedConfig.typeConfigs,
                                  array: {
                                    ...actualMixedConfig.typeConfigs?.array,
                                    length: {
                                      ...actualMixedConfig.typeConfigs?.array?.length,
                                      max: parseInt(e.target.value)
                                    }
                                  }
                                }
                              };
                              
                              if (configPath.length === 0) {
                                updateField(fieldId, 'mixedConfig', newConfig);
                              } else if (configPath.includes('objectSchema')) {
                                updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                              } else {
                                updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                              }
                            }}
                            className="w-full text-xs border rounded px-1 py-1"
                            placeholder="Max"
                          />
                        </div>
                      </div>
                    </div>
                    
                    {/* Element Configuration for Numbers */}
                    {actualMixedConfig.typeConfigs?.array?.elementType === 'number' && (
                      <div className="p-2 bg-green-50 rounded border border-green-200">
                        <h8 className="text-xs font-medium text-green-700 mb-2 block">Number Element Config</h8>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-xs text-gray-600 mb-1">Min</label>
                            <input
                              type="number"
                              value={actualMixedConfig.typeConfigs?.array?.elementConfig?.min || 1}
                              onChange={(e) => {
                                const newConfig = {
                                  ...actualMixedConfig,
                                  typeConfigs: {
                                    ...actualMixedConfig.typeConfigs,
                                    array: {
                                      ...actualMixedConfig.typeConfigs?.array,
                                      elementConfig: {
                                        ...actualMixedConfig.typeConfigs?.array?.elementConfig,
                                        min: parseInt(e.target.value)
                                      }
                                    }
                                  }
                                };
                                
                                if (configPath.length === 0) {
                                  updateField(fieldId, 'mixedConfig', newConfig);
                                } else if (configPath.includes('objectSchema')) {
                                  updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                                } else {
                                  updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                                }
                              }}
                              className="w-full text-xs border rounded px-1 py-1"
                            />
                          </div>
                          <div>
                            <label className="block text-xs text-gray-600 mb-1">Max</label>
                            <input
                              type="number"
                              value={actualMixedConfig.typeConfigs?.array?.elementConfig?.max || 100}
                              onChange={(e) => {
                                const newConfig = {
                                  ...actualMixedConfig,
                                  typeConfigs: {
                                    ...actualMixedConfig.typeConfigs,
                                    array: {
                                      ...actualMixedConfig.typeConfigs?.array,
                                      elementConfig: {
                                        ...actualMixedConfig.typeConfigs?.array?.elementConfig,
                                        max: parseInt(e.target.value)
                                      }
                                    }
                                  }
                                };
                                
                                if (configPath.length === 0) {
                                  updateField(fieldId, 'mixedConfig', newConfig);
                                } else if (configPath.includes('objectSchema')) {
                                  updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                                } else {
                                  updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                                }
                              }}
                              className="w-full text-xs border rounded px-1 py-1"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                    
                    {/* Nested Array Configuration */}
                    {actualMixedConfig.typeConfigs?.array?.elementType === 'array' && (
                      <div className="p-2 bg-orange-50 rounded border border-orange-200">
                        <h8 className="text-xs font-medium text-orange-700 mb-2 block">Nested Array Config</h8>
                        <div className="text-xs text-gray-600 mb-2">Configure the nested array structure</div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-xs text-gray-600 mb-1">Nested Element Type</label>
                            <select
                              value={actualMixedConfig.typeConfigs?.array?.nestedConfig?.elementType || 'string'}
                              onChange={(e) => {
                                const newConfig = {
                                  ...actualMixedConfig,
                                  typeConfigs: {
                                    ...actualMixedConfig.typeConfigs,
                                    array: {
                                      ...actualMixedConfig.typeConfigs?.array,
                                      nestedConfig: {
                                        ...actualMixedConfig.typeConfigs?.array?.nestedConfig,
                                        elementType: e.target.value
                                      }
                                    }
                                  }
                                };
                                
                                if (configPath.length === 0) {
                                  updateField(fieldId, 'mixedConfig', newConfig);
                                } else if (configPath.includes('objectSchema')) {
                                  updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                                } else {
                                  updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                                }
                              }}
                              className="w-full text-xs border rounded px-2 py-1"
                            >
                              <option value="string">String</option>
                              <option value="number">Number</option>
                              <option value="boolean">Boolean</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs text-gray-600 mb-1">Nested Length</label>
                            <div className="flex space-x-1">
                              <input
                                type="number"
                                min="1"
                                max="10"
                                value={actualMixedConfig.typeConfigs?.array?.nestedConfig?.length?.min || 1}
                                onChange={(e) => {
                                  const newConfig = {
                                    ...actualMixedConfig,
                                    typeConfigs: {
                                      ...actualMixedConfig.typeConfigs,
                                      array: {
                                        ...actualMixedConfig.typeConfigs?.array,
                                        nestedConfig: {
                                          ...actualMixedConfig.typeConfigs?.array?.nestedConfig,
                                          length: {
                                            ...actualMixedConfig.typeConfigs?.array?.nestedConfig?.length,
                                            min: parseInt(e.target.value)
                                          }
                                        }
                                      }
                                    }
                                  };
                                  
                                  if (configPath.length === 0) {
                                    updateField(fieldId, 'mixedConfig', newConfig);
                                  } else if (configPath.includes('objectSchema')) {
                                    updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                                  } else {
                                    updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                                  }
                                }}
                                className="w-full text-xs border rounded px-1 py-1"
                                placeholder="Min"
                              />
                              <span className="text-xs text-gray-400 self-center">-</span>
                              <input
                                type="number"
                                min="1"
                                max="10"
                                value={actualMixedConfig.typeConfigs?.array?.nestedConfig?.length?.max || 3}
                                onChange={(e) => {
                                  const newConfig = {
                                    ...actualMixedConfig,
                                    typeConfigs: {
                                      ...actualMixedConfig.typeConfigs,
                                      array: {
                                        ...actualMixedConfig.typeConfigs?.array,
                                        nestedConfig: {
                                          ...actualMixedConfig.typeConfigs?.array?.nestedConfig,
                                          length: {
                                            ...actualMixedConfig.typeConfigs?.array?.nestedConfig?.length,
                                            max: parseInt(e.target.value)
                                          }
                                        }
                                      }
                                    }
                                  };
                                  
                                  if (configPath.length === 0) {
                                    updateField(fieldId, 'mixedConfig', newConfig);
                                  } else if (configPath.includes('objectSchema')) {
                                    updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                                  } else {
                                    updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                                  }
                                }}
                                className="w-full text-xs border rounded px-1 py-1"
                                placeholder="Max"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                    
                    <div className="text-xs text-orange-600 italic">
                      Arrays in mixed types support basic element types and one level of nesting
                    </div>
                  </div>
                )}
                
                {selectedType === 'object' && (
                  <div className="space-y-3">
                    <h8 className="text-xs font-medium text-teal-700 mb-2 block">Object Schema Configuration</h8>
                    <div className="text-xs text-gray-600 mb-3">
                      Define the structure of objects that will appear in this mixed type array
                    </div>
                    
                    {/* Object Fields Management */}
                    <div className="space-y-2">
                      {Object.entries(actualMixedConfig.typeConfigs?.object?.objectSchema || {}).map(([fieldName, fieldConfig]) => (
                        <div key={fieldName} className="p-2 bg-teal-50 rounded border border-teal-200">
                          <div className="flex items-center justify-between mb-2">
                            <input
                              type="text"
                              value={fieldName}
                              onChange={(e) => {
                                const oldName = fieldName;
                                const newName = e.target.value;
                                if (newName && newName !== oldName) {
                                  const currentSchema = actualMixedConfig.typeConfigs?.object?.objectSchema || {};
                                  const newSchema = { ...currentSchema };
                                  newSchema[newName] = newSchema[oldName];
                                  delete newSchema[oldName];
                                  
                                  const newConfig = {
                                    ...actualMixedConfig,
                                    typeConfigs: {
                                      ...actualMixedConfig.typeConfigs,
                                      object: {
                                        ...actualMixedConfig.typeConfigs?.object,
                                        objectSchema: newSchema
                                      }
                                    }
                                  };
                                  
                                  if (configPath.length === 0) {
                                    updateField(fieldId, 'mixedConfig', newConfig);
                                  } else if (configPath.includes('objectSchema')) {
                                    updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                                  } else {
                                    updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                                  }
                                }
                              }}
                              className="text-xs font-medium border rounded px-2 py-1 bg-white flex-grow mr-2"
                              placeholder="Field name"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const currentSchema = actualMixedConfig.typeConfigs?.object?.objectSchema || {};
                                const newSchema = { ...currentSchema };
                                delete newSchema[fieldName];
                                
                                const newConfig = {
                                  ...actualMixedConfig,
                                  typeConfigs: {
                                    ...actualMixedConfig.typeConfigs,
                                    object: {
                                      ...actualMixedConfig.typeConfigs?.object,
                                      objectSchema: newSchema
                                    }
                                  }
                                };
                                
                                if (configPath.length === 0) {
                                  updateField(fieldId, 'mixedConfig', newConfig);
                                } else if (configPath.includes('objectSchema')) {
                                  updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                                } else {
                                  updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                                }
                              }}
                              className="text-xs bg-red-100 hover:bg-red-200 text-red-700 px-2 py-1 rounded transition-colors"
                            >
                              ✕
                            </button>
                          </div>
                          
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-xs text-gray-600 mb-1">Type</label>
                              <select
                                value={fieldConfig.type || 'string'}
                                onChange={(e) => {
                                  const currentSchema = actualMixedConfig.typeConfigs?.object?.objectSchema || {};
                                  const newSchema = {
                                    ...currentSchema,
                                    [fieldName]: {
                                      ...currentSchema[fieldName],
                                      type: e.target.value,
                                      random: true
                                    }
                                  };
                                  
                                  const newConfig = {
                                    ...actualMixedConfig,
                                    typeConfigs: {
                                      ...actualMixedConfig.typeConfigs,
                                      object: {
                                        ...actualMixedConfig.typeConfigs?.object,
                                        objectSchema: newSchema
                                      }
                                    }
                                  };
                                  
                                  if (configPath.length === 0) {
                                    updateField(fieldId, 'mixedConfig', newConfig);
                                  } else if (configPath.includes('objectSchema')) {
                                    updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                                  } else {
                                    updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                                  }
                                }}
                                className="w-full text-xs border rounded px-2 py-1"
                              >
                                <option value="string">String</option>
                                <option value="number">Number</option>
                                <option value="boolean">Boolean</option>
                              </select>
                            </div>
                            
                            {fieldConfig.type === 'number' && (
                              <div>
                                <label className="block text-xs text-gray-600 mb-1">Range</label>
                                <div className="flex space-x-1">
                                  <input
                                    type="number"
                                    value={fieldConfig.min || 1}
                                    onChange={(e) => {
                                      const currentSchema = actualMixedConfig.typeConfigs?.object?.objectSchema || {};
                                      const newSchema = {
                                        ...currentSchema,
                                        [fieldName]: {
                                          ...currentSchema[fieldName],
                                          min: parseInt(e.target.value)
                                        }
                                      };
                                      
                                      const newConfig = {
                                        ...actualMixedConfig,
                                        typeConfigs: {
                                          ...actualMixedConfig.typeConfigs,
                                          object: {
                                            ...actualMixedConfig.typeConfigs?.object,
                                            objectSchema: newSchema
                                          }
                                        }
                                      };
                                      
                                      if (configPath.length === 0) {
                                        updateField(fieldId, 'mixedConfig', newConfig);
                                      } else if (configPath.includes('objectSchema')) {
                                        updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                                      } else {
                                        updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                                      }
                                    }}
                                    className="w-full text-xs border rounded px-1 py-1"
                                    placeholder="Min"
                                  />
                                  <span className="text-xs text-gray-400 self-center">-</span>
                                  <input
                                    type="number"
                                    value={fieldConfig.max || 100}
                                    onChange={(e) => {
                                      const currentSchema = actualMixedConfig.typeConfigs?.object?.objectSchema || {};
                                      const newSchema = {
                                        ...currentSchema,
                                        [fieldName]: {
                                          ...currentSchema[fieldName],
                                          max: parseInt(e.target.value)
                                        }
                                      };
                                      
                                      const newConfig = {
                                        ...actualMixedConfig,
                                        typeConfigs: {
                                          ...actualMixedConfig.typeConfigs,
                                          object: {
                                            ...actualMixedConfig.typeConfigs?.object,
                                            objectSchema: newSchema
                                          }
                                        }
                                      };
                                      
                                      if (configPath.length === 0) {
                                        updateField(fieldId, 'mixedConfig', newConfig);
                                      } else if (configPath.includes('objectSchema')) {
                                        updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                                      } else {
                                        updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                                      }
                                    }}
                                    className="w-full text-xs border rounded px-1 py-1"
                                    placeholder="Max"
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                    
                    {/* Add Field Button */}
                    <button
                      type="button"
                      onClick={() => {
                        const currentSchema = actualMixedConfig.typeConfigs?.object?.objectSchema || {};
                        const newFieldName = `field${Object.keys(currentSchema).length + 1}`;
                        const newSchema = {
                          ...currentSchema,
                          [newFieldName]: {
                            type: 'string',
                            random: true
                          }
                        };
                        
                        const newConfig = {
                          ...actualMixedConfig,
                          typeConfigs: {
                            ...actualMixedConfig.typeConfigs,
                            object: {
                              ...actualMixedConfig.typeConfigs?.object,
                              objectSchema: newSchema
                            }
                          }
                        };
                        
                        if (configPath.length === 0) {
                          updateField(fieldId, 'mixedConfig', newConfig);
                        } else if (configPath.includes('objectSchema')) {
                          updateObjectArrayConfig(fieldId, configPath, 'mixedConfig', newConfig);
                        } else {
                          updateNestedConfig(fieldId, configPath, 'mixedConfig', newConfig);
                        }
                      }}
                      className="w-full text-xs bg-teal-100 hover:bg-teal-200 text-teal-700 px-3 py-2 rounded border border-teal-300 transition-colors"
                    >
                      + Add Object Field
                    </button>
                    
                    <div className="text-xs text-teal-600 italic">
                      Objects in mixed types support basic field types (string, number, boolean)
                    </div>
                  </div>
                )}
              </div>
            ))}
            
            {/* Weight Summary */}
            <div className="mt-4 p-2 bg-gray-50 rounded border border-gray-200">
              <h7 className="text-xs font-medium text-gray-700 mb-2 block">Distribution Preview</h7>
              <div className="flex space-x-1 h-4 rounded overflow-hidden">
                {(actualMixedConfig.mixedTypes || []).map(type => {
                  const weight = actualMixedConfig.typeWeights?.[type] || 20;
                  const totalWeight = (actualMixedConfig.mixedTypes || []).reduce((sum, t) => 
                    sum + (actualMixedConfig.typeWeights?.[t] || 20), 0);
                  const percentage = Math.round((weight / totalWeight) * 100);
                  
                  return (
                    <div
                      key={type}
                      className={`h-full flex items-center justify-center text-xs font-medium text-white ${
                        type === 'string' ? 'bg-blue-500' :
                        type === 'number' ? 'bg-green-500' :
                        type === 'boolean' ? 'bg-purple-500' :
                        type === 'array' ? 'bg-orange-500' :
                        type === 'object' ? 'bg-teal-500' :
                        'bg-gray-500'
                      }`}
                      style={{ width: `${percentage}%` }}
                      title={`${type}: ${percentage}%`}
                    >
                      {percentage > 15 ? `${percentage}%` : ''}
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-between text-xs text-gray-600 mt-1">
                {(actualMixedConfig.mixedTypes || []).map(type => {
                  const weight = actualMixedConfig.typeWeights?.[type] || 20;
                  const totalWeight = (actualMixedConfig.mixedTypes || []).reduce((sum, t) => 
                    sum + (actualMixedConfig.typeWeights?.[t] || 20), 0);
                  const percentage = Math.round((weight / totalWeight) * 100);
                  
                  return (
                    <span key={type} className="text-xs">
                      {type}: {percentage}%
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Add Nesting Button */}
        {isArray && !actualConfig.nestedConfig && depth < 4 && (
          <div className="mb-4">
            <button
              type="button"
              onClick={() => addNestingLevel(fieldId, [...configPath, 'nestedConfig'])}
              className="btn-secondary text-sm"
            >
              ➕ Add Nesting Level
            </button>
          </div>
        )}

        {/* Recursive Nested Configuration */}
        {isArray && actualConfig.nestedConfig && (
          <div className="mt-4">
            {renderNestedArrayConfig(
              actualConfig.nestedConfig, 
              fieldId, 
              [...configPath, 'nestedConfig'],
              [],
              depth + 1
            )}
          </div>
        )}
      </div>
    );
  };

  // Object Schema Management Functions
  const addObjectField = (fieldId, configPath = [], schemaPath = []) => {
    setFields(fields.map(field => {
      if (field.id === fieldId) {
        // Deep clone the entire field to avoid mutation
        let updatedField = JSON.parse(JSON.stringify(field));
        
        // Navigate to the correct object schema
        let currentSchema = updatedField;
        
        // Navigate through config path first (for nested arrays)
        for (const path of configPath) {
          if (!currentSchema[path]) {
            currentSchema[path] = path === 'objectConfig' ? { objectSchema: {} } : {};
          }
          currentSchema = currentSchema[path];
        }
        
        // Navigate through schema path
        for (const path of schemaPath) {
          if (!currentSchema.objectSchema) {
            currentSchema.objectSchema = {};
          }
          if (!currentSchema.objectSchema[path]) {
            currentSchema.objectSchema[path] = { type: 'object', random: true, objectSchema: {} };
          }
          currentSchema = currentSchema.objectSchema[path];
        }
        
        // Add new field
        const newFieldName = `field_${Date.now()}`;
        if (!currentSchema.objectSchema) {
          currentSchema.objectSchema = {};
        }
        currentSchema.objectSchema[newFieldName] = {
          type: 'string',
          random: true
        };
        
        return updatedField;
      }
      return field;
    }));
  };

  const removeObjectField = (fieldId, configPath = [], schemaPath = [], fieldName) => {
    setFields(fields.map(field => {
      if (field.id === fieldId) {
        // Deep clone the entire field to avoid mutation
        let updatedField = JSON.parse(JSON.stringify(field));
        
        // Navigate to the correct object schema
        let currentSchema = updatedField;
        
        // Navigate through config path
        for (const path of configPath) {
          currentSchema = currentSchema[path];
        }
        
        // Navigate through schema path
        for (const path of schemaPath) {
          currentSchema = currentSchema.objectSchema[path];
        }
        
        // Remove field
        if (currentSchema.objectSchema && currentSchema.objectSchema[fieldName]) {
          delete currentSchema.objectSchema[fieldName];
        }
        
        return updatedField;
      }
      return field;
    }));
  };

  const updateObjectField = (fieldId, configPath = [], schemaPath = [], fieldName, property, value) => {
    setFields(fields.map(field => {
      if (field.id === fieldId) {
        // Deep clone the entire field to avoid mutation
        let updatedField = JSON.parse(JSON.stringify(field));
        
        // Navigate to the correct object schema
        let currentSchema = updatedField;
        
        // Navigate through config path
        for (const path of configPath) {
          if (!currentSchema[path]) {
            currentSchema[path] = path === 'objectConfig' ? { objectSchema: {} } : {};
          }
          currentSchema = currentSchema[path];
        }
        
        // Navigate through schema path
        for (const path of schemaPath) {
          if (!currentSchema.objectSchema[path]) {
            currentSchema.objectSchema[path] = { type: 'object', random: true, objectSchema: {} };
          }
          currentSchema = currentSchema.objectSchema[path];
        }
        
        // Update field property
        if (!currentSchema.objectSchema[fieldName]) {
          currentSchema.objectSchema[fieldName] = { type: 'string', random: true };
        }
        
        if (property === 'name') {
          // Rename field
          const fieldConfig = currentSchema.objectSchema[fieldName];
          delete currentSchema.objectSchema[fieldName];
          currentSchema.objectSchema[value] = fieldConfig;
        } else {
          currentSchema.objectSchema[fieldName][property] = value;
          
          // Initialize array config when type changes to array
          if (property === 'type' && value === 'array') {
            currentSchema.objectSchema[fieldName].arrayConfig = {
              elementType: 'string',
              length: { min: 1, max: 5 },
              lengthType: 'range',
              elementConfig: { min: 1, max: 100 },
              nestedConfig: null,
              objectConfig: {
                objectSchema: {
                  id: { type: 'number', random: true },
                  name: { type: 'string', random: true }
                }
              },
              mixedConfig: {
                mixedTypes: ['string', 'number', 'boolean'],
                typeConfigs: {
                  string: {},
                  number: { min: 1, max: 100 },
                  boolean: {}
                }
              }
            };
          }
          
          // Initialize object schema when type changes to object
          if (property === 'type' && value === 'object' && !currentSchema.objectSchema[fieldName].objectSchema) {
            currentSchema.objectSchema[fieldName].objectSchema = {};
          }
          
          // Clear configs when type changes away from array/object
          if (property === 'type' && value !== 'array') {
            delete currentSchema.objectSchema[fieldName].arrayConfig;
          }
          if (property === 'type' && value !== 'object') {
            delete currentSchema.objectSchema[fieldName].objectSchema;
          }
        }
        
        return updatedField;
      }
      return field;
    }));
  };

  const renameObjectField = (fieldId, configPath = [], schemaPath = [], oldName, newName) => {
    updateObjectField(fieldId, configPath, schemaPath, oldName, 'name', newName);
  };

  // Special function to update array configs within object schemas
  const updateObjectArrayConfig = (fieldId, configPath, property, value) => {
    console.log(`Updating object array config for field ${fieldId}, path:`, configPath, `property ${property} to:`, value);
    
    setFields(fields.map(field => {
      if (field.id === fieldId) {
        // Deep clone the entire field to avoid mutation
        const updatedField = JSON.parse(JSON.stringify(field));
        
        // Navigate to the correct nested level
        let currentConfig = updatedField;
        for (let i = 0; i < configPath.length; i++) {
          const path = configPath[i];
          
          // Create the nested config if it doesn't exist
          if (!currentConfig[path]) {
            if (path === 'arrayConfig') {
              currentConfig[path] = {
                elementType: 'string',
                length: { min: 1, max: 5 },
                lengthType: 'range',
                elementConfig: { min: 1, max: 100 },
                nestedConfig: null,
                objectConfig: {
                  objectSchema: {
                    id: { type: 'number', random: true },
                    name: { type: 'string', random: true }
                  }
                },
                mixedConfig: {
                  mixedTypes: ['string', 'number', 'boolean'],
                  typeConfigs: {
                    string: {},
                    number: { min: 1, max: 100 },
                    boolean: {}
                  }
                }
              };
            } else {
              currentConfig[path] = {};
            }
          }
          
          currentConfig = currentConfig[path];
        }
        
        // Update the property safely
        if (currentConfig) {
          if (property === 'elementType') {
            currentConfig.elementType = value;
            
            // Reset and initialize dependent configurations when changing element types
            if (value !== 'array') {
              currentConfig.nestedConfig = null;
            }
            
            if (value === 'object') {
              currentConfig.objectConfig = {
                objectSchema: {
                  id: { type: 'number', random: true },
                  name: { type: 'string', random: true }
                }
              };
            }
            
            if (value === 'mixed') {
              currentConfig.mixedConfig = {
                mixedTypes: ['string', 'number', 'boolean'],
                typeWeights: {
                  string: 33,
                  number: 33,
                  boolean: 34
                },
                typeConfigs: {
                  string: {
                    pattern: 'text',
                    length: { min: 3, max: 15 }
                  },
                  number: { 
                    min: 1, 
                    max: 100, 
                    decimals: 0, 
                    allowNegative: false 
                  },
                  boolean: {
                    trueProbability: 50
                  },
                  array: {
                    elementType: 'string',
                    length: { min: 1, max: 3 },
                    elementConfig: {}
                  },
                  object: {
                    objectSchema: {
                      id: { type: 'number', random: true, min: 1, max: 1000 },
                      name: { type: 'string', random: true }
                    }
                  }
                }
              };
            }
          } else if (property === 'length' && typeof value === 'object') {
            currentConfig.length = { ...(currentConfig.length || {}), ...value };
          } else {
            currentConfig[property] = value;
          }
        }
        
        console.log('Updated object array config, field:', updatedField);
        return updatedField;
      }
      return field;
    }));
  };

  // Render Object Schema Editor - supports unlimited nesting
  const renderObjectSchemaEditor = (schema, fieldId, configPath = [], schemaPath = [], depth = 0) => {
    if (depth > 6) {
      return (
        <div className="text-xs text-gray-500 p-2 bg-gray-100 rounded">
          🚫 Maximum depth reached to prevent UI overflow
        </div>
      );
    }

    const safeSchema = schema || {};
    const fields = Object.entries(safeSchema);
    
    const depthColors = [
      'bg-green-50 border-green-200',   // depth 0
      'bg-teal-50 border-teal-200',     // depth 1  
      'bg-cyan-50 border-cyan-200',     // depth 2
      'bg-blue-50 border-blue-200',     // depth 3
      'bg-indigo-50 border-indigo-200', // depth 4
      'bg-purple-50 border-purple-200', // depth 5
      'bg-pink-50 border-pink-200'      // depth 6
    ];
    
    const depthColor = depthColors[depth] || 'bg-gray-50 border-gray-200';
    
    return (
      <div className={`p-3 rounded border ${depthColor}`}>
        <div className="flex justify-between items-center mb-3">
          <h6 className="text-sm font-medium text-gray-800">
            {depth === 0 ? 'Object Schema' : `Nested Object (depth ${depth})`}
            <span className="ml-2 text-xs text-gray-500">
              {fields.length} field{fields.length !== 1 ? 's' : ''}
            </span>
          </h6>
          <button
            type="button"
            onClick={() => addObjectField(fieldId, configPath, schemaPath)}
            className="text-xs text-green-600 hover:text-green-800 px-2 py-1 bg-green-100 rounded"
          >
            ➕ Add Field
          </button>
        </div>

        {fields.length === 0 && (
          <div className="text-xs text-gray-500 text-center p-4 border border-dashed border-gray-300 rounded">
            No fields defined. Click "Add Field" to start building your object schema.
          </div>
        )}

        <div className="space-y-3">
          {fields.map(([fieldName, fieldConfig], index) => (
            <div key={`${fieldName}_${index}`} className="p-3 bg-white rounded border border-gray-200">
              {/* Field Header */}
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center space-x-2 flex-1">
                  <input
                    type="text"
                    value={fieldName}
                    onChange={(e) => renameObjectField(fieldId, configPath, schemaPath, fieldName, e.target.value)}
                    className="input-field text-sm font-medium flex-1 max-w-xs"
                    placeholder="Field name"
                  />
                  <select
                    value={fieldConfig.type || 'string'}
                    onChange={(e) => updateObjectField(fieldId, configPath, schemaPath, fieldName, 'type', e.target.value)}
                    className="select-field text-sm w-32"
                  >
                    <option value="string">String</option>
                    <option value="number">Number</option>
                    <option value="boolean">Boolean</option>
                    <option value="array">Array</option>
                    <option value="object">Object</option>
                  </select>
                  <label className="flex items-center space-x-1 text-xs">
                    <input
                      type="checkbox"
                      checked={fieldConfig.random !== false}
                      onChange={(e) => updateObjectField(fieldId, configPath, schemaPath, fieldName, 'random', e.target.checked)}
                      className="rounded"
                    />
                    <span>Random</span>
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => removeObjectField(fieldId, configPath, schemaPath, fieldName)}
                  className="text-xs text-red-600 hover:text-red-800"
                >
                  ✕
                </button>
              </div>

              {/* Field Value Configuration */}
              {fieldConfig.random === false && (
                <div className="mb-3">
                  <label className="block text-xs font-medium text-gray-600 mb-1">Fixed Value</label>
                  <input
                    type="text"
                    value={fieldConfig.value || ''}
                    onChange={(e) => updateObjectField(fieldId, configPath, schemaPath, fieldName, 'value', e.target.value)}
                    className="input-field text-sm w-full"
                    placeholder="Enter fixed value"
                  />
                </div>
              )}

              {/* Number Configuration */}
              {fieldConfig.type === 'number' && fieldConfig.random !== false && (
                <div className="grid grid-cols-2 gap-2 mb-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Min</label>
                    <input
                      type="number"
                      value={fieldConfig.min || 1}
                      onChange={(e) => updateObjectField(fieldId, configPath, schemaPath, fieldName, 'min', parseInt(e.target.value))}
                      className="input-field text-sm w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Max</label>
                    <input
                      type="number"
                      value={fieldConfig.max || 100}
                      onChange={(e) => updateObjectField(fieldId, configPath, schemaPath, fieldName, 'max', parseInt(e.target.value))}
                      className="input-field text-sm w-full"
                    />
                  </div>
                </div>
              )}

              {/* Array Configuration */}
              {fieldConfig.type === 'array' && (
                <div className="mt-3">
                  <div className="text-xs font-medium text-gray-700 mb-2">Array Configuration</div>
                  <div className="bg-blue-50 border border-blue-200 rounded p-2">
                    {renderNestedArrayConfig(
                      fieldConfig.arrayConfig || {
                        elementType: 'string',
                        length: { min: 1, max: 5 },
                        lengthType: 'range',
                        elementConfig: { min: 1, max: 100 },
                        nestedConfig: null,
                        objectConfig: {
                          objectSchema: {
                            id: { type: 'number', random: true },
                            name: { type: 'string', random: true }
                          }
                        },
                        mixedConfig: {
                          mixedTypes: ['string', 'number', 'boolean'],
                          typeConfigs: {
                            string: {},
                            number: { min: 1, max: 100 },
                            boolean: {}
                          }
                        }
                      },
                      fieldId,
                      [...configPath, 'objectSchema', fieldName, 'arrayConfig'],
                      [],
                      depth + 1
                    )}
                  </div>
                </div>
              )}

              {/* Nested Object Configuration */}
              {fieldConfig.type === 'object' && (
                <div className="mt-3">
                  <div className="text-xs font-medium text-gray-700 mb-2">Nested Object Schema</div>
                  {renderObjectSchemaEditor(
                    fieldConfig.objectSchema,
                    fieldId,
                    configPath,
                    [...schemaPath, fieldName],
                    depth + 1
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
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

      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-800 mb-2">
            Create New Template
          </h1>
          <p className="text-gray-600">
            Define the structure for your JSON data generation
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
          <Link to="/new" className="btn-primary">
            ➕ New Template
          </Link>
          <Link to="/edit" className="btn-secondary">
            ✏️ Edit Templates
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Template Form */}
          <div className="card">
            <h2 className="text-2xl font-semibold mb-4">Template Configuration</h2>
            
            <form onSubmit={handleSave} className="space-y-6">
              {/* Template Name */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Template Name
                </label>
                <input
                  type="text"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="Enter template name..."
                  className="input-field"
                  required
                />
              </div>

              {/* Fields */}
              <div>
                <div className="flex justify-between items-center mb-4">
                  <label className="block text-sm font-medium text-gray-700">
                    Fields ({fields.length})
                  </label>
                  <button
                    type="button"
                    onClick={addField}
                    className="btn-primary text-sm"
                  >
                    ➕ Add Field
                  </button>
                </div>

                <div className="space-y-4">
                  {fields.map((field) => (
                    <div key={field.id} className="p-4 border border-gray-200 rounded-lg bg-gray-50">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Field Name */}
                        <div>
                          <label className="block text-xs font-medium text-gray-600 mb-1">
                            Field Name
                          </label>
                          <input
                            type="text"
                            value={field.name}
                            onChange={(e) => updateField(field.id, 'name', e.target.value)}
                            placeholder="e.g., name, age, email"
                            className="input-field text-sm"
                          />
                        </div>

                        {/* Field Type */}
                        <div>
                          <label className="block text-xs font-medium text-gray-600 mb-1">
                            Data Type
                          </label>
                          <select
                            value={field.type}
                            onChange={(e) => updateField(field.id, 'type', e.target.value)}
                            className="select-field text-sm"
                          >
                            <option value="string">String</option>
                            <option value="number">Number</option>
                            <option value="boolean">Boolean</option>
                            <option value="array">Array</option>
                            <option value="object">Object</option>
                          </select>
                        </div>
                      </div>

                      {/* Array Configuration */}
                      {field.type === 'array' && (
                        <div className="mt-4">
                          {renderNestedArrayConfig(field, field.id)}
                        </div>
                      )}

                      {/* Object Configuration */}
                      {field.type === 'object' && (
                        <div className="mt-4">
                          <h3 className="text-xl font-semibold mb-3">Object Schema</h3>
                          <div className="space-y-3">
                            {Object.entries(field.objectConfig?.objectSchema || {}).map(([key, config], index) => (
                              <div key={index} className="flex items-center justify-between p-2 bg-white rounded border">
                                <div className="flex-1">
                                  <input
                                    type="text"
                                    value={key}
                                    onChange={(e) => renameObjectField(field.id, [], [], key, e.target.value)}
                                    placeholder="Field name"
                                    className="input-field text-sm"
                                  />
                                </div>
                                <select
                                  value={config.type}
                                  onChange={(e) => updateObjectField(field.id, [], [], key, 'type', e.target.value)}
                                  className="select-field text-sm w-24"
                                >
                                  <option value="string">String</option>
                                  <option value="number">Number</option>
                                  <option value="boolean">Boolean</option>
                                  <option value="array">Array</option>
                                  <option value="object">Object</option>
                                </select>
                                <span className="text-xs text-gray-500">
                                  {config.random ? 'random' : 'fixed'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => removeObjectField(field.id, [], [], key)}
                                  className="text-xs text-red-600 hover:text-red-800"
                                >
                                  ✕
                                </button>
                              </div>
                            ))}
                            <button
                              type="button"
                              onClick={() => addObjectField(field.id, [], [])}
                              className="btn-secondary text-sm"
                            >
                              ➕ Add Field
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Object Type Configuration */}
                      {field.type === 'object' && (
                        <div className="mb-4">
                          <h6 className="text-sm font-medium text-teal-800 mb-3">Object Schema Configuration</h6>
                          <div className="text-xs text-gray-600 mb-3">
                            Define the structure of this object. You can create complex nested schemas with unlimited depth.
                          </div>
                          
                          {renderObjectSchemaEditor(
                            field.objectConfig?.objectSchema,
                            field.id,
                            ['objectConfig'],
                            [],
                            0
                          )}
                        </div>
                      )}

                      {/* Random vs Fixed */}
                      <div className="mt-4">
                        <div className="flex items-center space-x-4 mb-2">
                          <label className="flex items-center">
                            <input
                              type="radio"
                              checked={field.random}
                              onChange={() => updateField(field.id, 'random', true)}
                              className="mr-2"
                            />
                            <span className="text-sm">Random values</span>
                          </label>
                          <label className="flex items-center">
                            <input
                              type="radio"
                              checked={!field.random}
                              onChange={() => updateField(field.id, 'random', false)}
                              className="mr-2"
                            />
                            <span className="text-sm">Fixed value</span>
                          </label>
                        </div>

                        {/* Fixed Value Input */}
                        {!field.random && (
                          <input
                            type={field.type === 'number' ? 'number' : 'text'}
                            value={field.value}
                            onChange={(e) => updateField(field.id, 'value', e.target.value)}
                            placeholder={`Enter fixed ${field.type} value...`}
                            className="input-field text-sm"
                          />
                        )}

                        {/* Number Range Configuration */}
                        {field.random && field.type === 'number' && (
                          <div className="mt-3">
                            <label className="block text-xs font-medium text-gray-600 mb-2">
                              Number Range
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-xs text-gray-500 mb-1">Min</label>
                                <input
                                  type="number"
                                  value={field.numberConfig?.min || 1}
                                  onChange={(e) => updateField(field.id, 'numberConfig', {
                                    ...field.numberConfig,
                                    min: parseInt(e.target.value) || 1
                                  })}
                                  placeholder="Min value"
                                  className="input-field text-sm"
                                />
                              </div>
                              <div>
                                <label className="block text-xs text-gray-500 mb-1">Max</label>
                                <input
                                  type="number"
                                  value={field.numberConfig?.max || 100}
                                  onChange={(e) => updateField(field.id, 'numberConfig', {
                                    ...field.numberConfig,
                                    max: parseInt(e.target.value) || 100
                                  })}
                                  placeholder="Max value"
                                  className="input-field text-sm"
                                />
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Remove Button */}
                      <div className="mt-4 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removeField(field.id)}
                          className="btn-danger text-sm"
                        >
                          🗑️ Remove
                        </button>
                      </div>
                    </div>
                  ))}

                  {fields.length === 0 && (
                    <div className="text-center py-8 text-gray-500">
                      <div className="text-4xl mb-2">📝</div>
                      <p>No fields added yet. Click "Add Field" to get started.</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Save Button */}
              <div className="flex space-x-4">
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={connectionStatus !== 'connected' || fields.length === 0}
                >
                  💾 Save Template
                </button>
                <Link to="/edit" className="btn-secondary">
                  Cancel
                </Link>
              </div>
            </form>
          </div>

          {/* Preview */}
          <div className="card">
            <h2 className="text-2xl font-semibold mb-4">Template Preview</h2>
            
            {fields.length > 0 ? (
              <div>
                <div className="mb-4">
                  <h3 className="text-sm font-medium text-gray-700 mb-2">
                    Template Structure:
                  </h3>
                  <pre className="p-3 bg-gray-100 rounded text-xs overflow-x-auto">
                    {previewTemplate()}
                  </pre>
                </div>

                <div>
                  <h3 className="text-sm font-medium text-gray-700 mb-2">
                    Field Summary:
                  </h3>
                  <div className="space-y-2">
                    {fields.map((field) => (
                      <div key={field.id} className="flex items-center justify-between p-2 bg-gray-100 rounded text-sm">
                        <span className="font-medium">{field.name || 'Unnamed'}</span>
                        <div className="flex items-center space-x-2">
                          <span className={`px-2 py-1 rounded text-xs ${
                            field.type === 'string' ? 'bg-blue-100 text-blue-700' :
                            field.type === 'number' ? 'bg-green-100 text-green-700' :
                            field.type === 'boolean' ? 'bg-purple-100 text-purple-700' :
                            field.type === 'array' ? 'bg-orange-100 text-orange-700' :
                            field.type === 'object' ? 'bg-teal-100 text-teal-700' :
                            'bg-gray-100 text-gray-700'
                          }`}>
                            {field.type}
                            {field.type === 'array' && field.elementType && (
                              <span className="ml-1 text-xs opacity-75">
                                [{field.elementType}]
                              </span>
                            )}
                            {field.type === 'object' && Object.keys(field.objectConfig?.objectSchema || {}).length > 0 && (
                              <span className="ml-1 text-xs opacity-75">
                                ({Object.keys(field.objectConfig?.objectSchema || {}).length})
                              </span>
                            )}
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
                </div>
              </div>
            ) : (
              <div className="text-center py-8 text-gray-500">
                <div className="text-4xl mb-2">👁️</div>
                <p>Add fields to see the template preview</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default NewTemplate; 