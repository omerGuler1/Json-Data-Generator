/**
 * Template Utilities
 * Reusable functions for template creation and management
 */

// Create nested configuration structure for arrays
export const createNestedConfig = (depth = 1) => ({
  elementType: 'string',
  length: { min: 1, max: 3 },
  lengthType: 'range',
  fixedLength: 2,
  elementConfig: { min: 1, max: 100 },
  nestedConfig: depth > 1 ? createNestedConfig(depth - 1) : null,
  nestingDepth: depth
});

// Generate sample data from field configuration
export const generateSampleData = (fields) => {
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

// Create default field configuration
export const createDefaultField = () => ({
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
});

// Validate field configuration
export const validateFields = (fields, templateName) => {
  const errors = [];

  // Check template name
  if (!templateName.trim()) {
    errors.push('Please enter a template name');
  }

  // Check if fields exist
  if (fields.length === 0) {
    errors.push('Please add at least one field');
  }

  // Check for duplicate or empty field names
  const fieldNames = fields.map(f => f.name.trim()).filter(Boolean);
  if (fieldNames.length !== new Set(fieldNames).size) {
    errors.push('Field names must be unique');
  }

  if (fieldNames.length !== fields.length) {
    errors.push('All fields must have names');
  }

  // Validate fixed values
  for (const field of fields) {
    if (!field.random && !field.value.trim()) {
      errors.push(`Field "${field.name}" needs a fixed value`);
    }
  }

  return errors;
};

// Get field type color for UI
export const getFieldTypeColor = (type) => {
  switch (type) {
    case 'string':
      return 'bg-blue-100 text-blue-700';
    case 'number':
      return 'bg-green-100 text-green-700';
    case 'boolean':
      return 'bg-purple-100 text-purple-700';
    case 'array':
      return 'bg-orange-100 text-orange-700';
    case 'object':
      return 'bg-teal-100 text-teal-700';
    case 'mixed':
      return 'bg-pink-100 text-pink-700';
    default:
      return 'bg-gray-100 text-gray-700';
  }
};

// Field update helper
export const updateFieldProperty = (fields, fieldId, property, value) => {
  return fields.map(field => 
    field.id === fieldId 
      ? { ...field, [property]: value }
      : field
  );
};

// Remove field helper
export const removeFieldById = (fields, fieldId) => {
  return fields.filter(field => field.id !== fieldId);
};
