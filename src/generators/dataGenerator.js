/**
 * Data Generation Engine
 * Handles all data generation logic including random values, templates, and complex types
 */

// Generate random data based on field type
function generateRandomValue(fieldType, config = {}) {
  switch (fieldType) {
    case 'string':
      return generateAdvancedString(config);
    
    case 'number':
      return generateAdvancedNumber(config);
    
    case 'boolean':
      return generateAdvancedBoolean(config);
    
    case 'array':
      return generateRandomArray(config);
    
    case 'object':
      return generateRandomObject(config);
      
    case 'mixed':
      return generateMixedValue(config);
      
    default:
      return 'unknown_type';
  }
}

// Generate advanced string values with various patterns
function generateAdvancedString(config = {}) {
  const pattern = config.pattern || 'text';
  const minLength = config.minLength || config.min || 1;
  const maxLength = config.maxLength || config.max || 20;
  
  switch (pattern) {
    case 'alphanumeric':
      return generateAlphanumeric(minLength, maxLength);
    case 'email':
      return generateEmailLike();
    case 'url':
      return generateUrlLike();
    case 'uuid':
      return generateUuidLike();
    case 'name':
      const names = ['Alice', 'Bob', 'Charlie', 'Diana', 'Eve', 'Frank', 'Grace', 'Henry', 'Ivy', 'Jack'];
      return names[Math.floor(Math.random() * names.length)];
    case 'address':
      const addresses = ['123 Main St', '456 Oak Ave', '789 Pine Rd', '321 Elm Dr', '654 Maple Ln'];
      return addresses[Math.floor(Math.random() * addresses.length)];
    default:
      // Generate text-like strings
      const words = ['Lorem', 'ipsum', 'dolor', 'sit', 'amet', 'consectetur', 'adipiscing', 'elit', 'sed', 'do'];
      const wordCount = Math.floor(Math.random() * 3) + 1;
      return Array.from({length: wordCount}, () => words[Math.floor(Math.random() * words.length)]).join(' ');
  }
}

// Generate alphanumeric strings
function generateAlphanumeric(minLength, maxLength) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const length = Math.floor(Math.random() * (maxLength - minLength + 1)) + minLength;
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

// Generate email-like strings
function generateEmailLike() {
  const usernames = ['user', 'admin', 'test', 'demo', 'sample', 'john', 'jane', 'alice', 'bob'];
  const domains = ['example.com', 'test.org', 'demo.net', 'sample.io', 'localhost'];
  const username = usernames[Math.floor(Math.random() * usernames.length)];
  const domain = domains[Math.floor(Math.random() * domains.length)];
  const randomNum = Math.floor(Math.random() * 1000);
  return `${username}${randomNum}@${domain}`;
}

// Generate URL-like strings  
function generateUrlLike() {
  const protocols = ['http', 'https'];
  const domains = ['example.com', 'test.org', 'demo.net', 'api.service.io'];
  const paths = ['/api/users', '/data', '/endpoint', '/service', '/health'];
  const protocol = protocols[Math.floor(Math.random() * protocols.length)];
  const domain = domains[Math.floor(Math.random() * domains.length)];
  const path = paths[Math.floor(Math.random() * paths.length)];
  return `${protocol}://${domain}${path}`;
}

// Generate UUID-like strings
function generateUuidLike() {
  const { v4: uuidv4 } = require('uuid');
  return uuidv4();
}

// Generate advanced number values with decimal places and ranges
function generateAdvancedNumber(config = {}) {
  const min = config.min !== undefined ? config.min : 1;
  const max = config.max !== undefined ? config.max : 1000;
  const decimals = config.decimals || 0;
  const allowNegative = config.allowNegative || false;
  
  let value = Math.random() * (max - min) + min;
  
  // Apply negative possibility
  if (allowNegative && Math.random() > 0.5) {
    value = -value;
  }
  
  // Apply decimal places
  if (decimals > 0) {
    value = parseFloat(value.toFixed(decimals));
  } else {
    value = Math.floor(value);
  }
  
  return value;
}

// Generate advanced boolean values with custom probabilities
function generateAdvancedBoolean(config = {}) {
  const trueProbability = config.trueProbability !== undefined ? config.trueProbability : 50;
  return Math.random() * 100 < trueProbability;
}

// Generate random arrays with nested support
function generateRandomArray(config, currentDepth = 0, maxDepth = 10) {
  // Prevent infinite recursion
  if (currentDepth > maxDepth) {
    return [];
  }
  
  const elementType = config.elementType || 'string';
  const length = config.length || { min: 1, max: 5 };
  
  // Determine array length
  let arrayLength;
  if (typeof length === 'number') {
    arrayLength = length;
  } else if (length.min !== undefined && length.max !== undefined) {
    arrayLength = Math.floor(Math.random() * (length.max - length.min + 1)) + length.min;
  } else {
    arrayLength = Math.floor(Math.random() * 5) + 1;
  }
  
  const array = [];
  
  for (let i = 0; i < arrayLength; i++) {
    let element;
    
    if (elementType === 'array' && config.nestedConfig) {
      // Recursively generate nested arrays
      element = generateRandomArray(config.nestedConfig, currentDepth + 1, maxDepth);
    } else if (elementType === 'object' && config.objectConfig) {
      // Generate object elements
      element = generateRandomObject(config.objectConfig);
    } else if (elementType === 'mixed' && config.mixedConfig) {
      // Generate mixed type elements
      element = generateMixedValue(config.mixedConfig);
    } else {
      // Generate simple type elements
      const elementConfig = config.elementConfig || {};
      element = generateRandomValue(elementType, elementConfig);
    }
    
    array.push(element);
  }
  
  return array;
}

// Generate random objects
function generateRandomObject(config) {
  const obj = {};
  const objectSchema = config.objectSchema || config;
  
  for (const [key, fieldConfig] of Object.entries(objectSchema)) {
    if (fieldConfig.random !== false) {
      obj[key] = generateRandomValue(fieldConfig.type || 'string', fieldConfig);
    } else {
      obj[key] = fieldConfig.value || null;
    }
  }
  
  return obj;
}

// Generate mixed type values
function generateMixedValue(config) {
  const mixedTypes = config.mixedTypes || ['string', 'number', 'boolean'];
  const weights = config.weights || mixedTypes.map(() => 1);
  const typeConfigs = config.typeConfigs || {};
  
  // Select random type based on weights
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  let randomWeight = Math.random() * totalWeight;
  let selectedType = mixedTypes[0];
  
  for (let i = 0; i < mixedTypes.length; i++) {
    randomWeight -= weights[i];
    if (randomWeight <= 0) {
      selectedType = mixedTypes[i];
      break;
    }
  }
  
  // Generate value of selected type
  const typeConfig = typeConfigs[selectedType] || {};
  
  if (selectedType === 'array') {
    return generateRandomArray(typeConfig);
  } else if (selectedType === 'object') {
    return generateRandomObject(typeConfig);
  } else {
    return generateRandomValue(selectedType, typeConfig);
  }
}

// Parse nested array configurations for unlimited depth
function parseNestedArrayConfig(config, depth = 0) {
  const MAX_DEPTH = 10; // Prevent infinite recursion
  
  if (depth > MAX_DEPTH || !config.nestedConfig) {
    return config;
  }
  
  const result = { ...config };
  
  // Recursively parse nested configurations
  if (config.nestedConfig) {
    result.nestedConfig = parseNestedArrayConfig(config.nestedConfig, depth + 1);
  }
  
  return result;
}

// Enhanced template system with topic support
function generateDataFromTemplate(template, options = {}) {
  const data = {};
  
  for (const [fieldName, fieldConfig] of Object.entries(template)) {
    let processedConfig = fieldConfig;
    
    // Parse nested array configurations for unlimited depth
    if (fieldConfig.type === 'array') {
      processedConfig = parseNestedArrayConfig(fieldConfig);
    }
    
    if (processedConfig.random) {
      data[fieldName] = generateRandomValue(processedConfig.type, processedConfig);
    } else {
      // Use fixed value if provided, otherwise generate random
      data[fieldName] = processedConfig.value !== undefined 
        ? processedConfig.value 
        : generateRandomValue(processedConfig.type, processedConfig);
    }
  }
  
  // Add template metadata if requested
  if (options.includeMetadata) {
    data._templateMeta = {
      generatedAt: new Date().toISOString(),
      template: options.templateName || 'unknown'
    };
  }
  
  return data;
}

module.exports = {
  generateRandomValue,
  generateAdvancedString,
  generateAlphanumeric,
  generateEmailLike,
  generateUrlLike,
  generateUuidLike,
  generateAdvancedNumber,
  generateAdvancedBoolean,
  generateRandomArray,
  generateRandomObject,
  generateMixedValue,
  parseNestedArrayConfig,
  generateDataFromTemplate
};
