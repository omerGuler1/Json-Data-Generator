const fs = require('fs');
const path = require('path');

/**
 * Template Management System
 * Handles loading, saving, and deleting JSON templates
 */

const templatesDir = path.join(__dirname, '../../templates');

// Load all templates from the templates directory
function loadTemplates() {
  try {
    if (!fs.existsSync(templatesDir)) {
      fs.mkdirSync(templatesDir, { recursive: true });
      console.log('📁 Created templates directory');
    }
    
    const templateFiles = fs.readdirSync(templatesDir).filter(file => file.endsWith('.json'));
    console.log(`📋 Found ${templateFiles.length} template files`);
    
    const templates = templateFiles.map(file => {
      try {
        const filePath = path.join(templatesDir, file);
        const content = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        const templateName = path.basename(file, '.json');
        
        console.log(`📄 Loaded template: ${templateName}`);
        return {
          name: templateName,
          content: content,
          file: file,
          size: fs.statSync(filePath).size,
          modified: fs.statSync(filePath).mtime
        };
      } catch (error) {
        console.error(`❌ Error loading template ${file}:`, error);
        return null;
      }
    }).filter(Boolean);
    
    console.log(`✅ Successfully loaded ${templates.length} templates`);
    return templates;
  } catch (error) {
    console.error('❌ Error loading templates:', error);
    return [];
  }
}

// Save template to file
function saveTemplate(name, template) {
  try {
    if (!name || !name.trim()) {
      throw new Error('Template name is required');
    }
    
    if (!template || typeof template !== 'object') {
      throw new Error('Template content is required and must be an object');
    }
    
    // Ensure templates directory exists
    if (!fs.existsSync(templatesDir)) {
      fs.mkdirSync(templatesDir, { recursive: true });
    }
    
    const templatePath = path.join(templatesDir, `${name.trim()}.json`);
    const templateData = JSON.stringify(template, null, 2);
    
    fs.writeFileSync(templatePath, templateData);
    console.log(`💾 Template saved: ${name} (${templateData.length} bytes)`);
    return true;
  } catch (error) {
    console.error('❌ Error saving template:', error);
    return false;
  }
}

// Delete template file
function deleteTemplate(name) {
  try {
    if (!name || !name.trim()) {
      throw new Error('Template name is required');
    }
    
    const templatePath = path.join(templatesDir, `${name.trim()}.json`);
    
    if (!fs.existsSync(templatePath)) {
      console.log(`⚠️ Template not found: ${name}`);
      return false;
    }
    
    fs.unlinkSync(templatePath);
    console.log(`🗑️ Template deleted: ${name}`);
    return true;
  } catch (error) {
    console.error('❌ Error deleting template:', error);
    return false;
  }
}

// Validate template structure
function validateTemplate(template) {
  if (!template || typeof template !== 'object') {
    return { valid: false, error: 'Template must be an object' };
  }
  
  const errors = [];
  
  for (const [fieldName, fieldConfig] of Object.entries(template)) {
    if (!fieldConfig || typeof fieldConfig !== 'object') {
      errors.push(`Field '${fieldName}' must be an object`);
      continue;
    }
    
    if (!fieldConfig.type) {
      errors.push(`Field '${fieldName}' is missing 'type' property`);
    }
    
    const validTypes = ['string', 'number', 'boolean', 'array', 'object', 'mixed'];
    if (fieldConfig.type && !validTypes.includes(fieldConfig.type)) {
      errors.push(`Field '${fieldName}' has invalid type '${fieldConfig.type}'`);
    }
    
    if (fieldConfig.random === undefined) {
      errors.push(`Field '${fieldName}' is missing 'random' property`);
    }
  }
  
  return {
    valid: errors.length === 0,
    errors: errors
  };
}

// Get template statistics
function getTemplateStats() {
  try {
    const templates = loadTemplates();
    const totalSize = templates.reduce((sum, template) => sum + template.size, 0);
    
    return {
      totalTemplates: templates.length,
      totalSize: totalSize,
      averageSize: templates.length > 0 ? Math.round(totalSize / templates.length) : 0,
      templates: templates.map(template => ({
        name: template.name,
        size: template.size,
        modified: template.modified,
        fieldCount: Object.keys(template.content).length
      }))
    };
  } catch (error) {
    console.error('❌ Error getting template stats:', error);
    return {
      totalTemplates: 0,
      totalSize: 0,
      averageSize: 0,
      templates: []
    };
  }
}

// Extract topics from template name and structure
function extractTopicsFromTemplate(templateName, template) {
  const topics = [];
  
  // Default topic based on template name
  const defaultTopic = `/topic/${templateName.toLowerCase().replace(/\s+/g, '-')}/default`;
  topics.push(defaultTopic);
  
  // Look for STOMP-specific configurations in template
  if (template._stomp && template._stomp.topics) {
    template._stomp.topics.forEach(topic => {
      if (typeof topic === 'string') {
        topics.push(topic);
      }
    });
  }
  
  // Look for fields that might indicate topic structure
  if (template.topic && template.title) {
    const dynamicTopic = `/topic/${template.topic}/${template.title}`;
    topics.push(dynamicTopic);
  }
  
  return [...new Set(topics)]; // Remove duplicates
}

module.exports = {
  loadTemplates,
  saveTemplate,
  deleteTemplate,
  validateTemplate,
  getTemplateStats,
  extractTopicsFromTemplate
};
