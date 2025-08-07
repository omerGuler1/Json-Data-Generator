import React from 'react';

/**
 * Template Preview Component
 * Shows preview of template structure and field summary
 */

const TemplatePreview = ({ fields, generateSampleData }) => {
  
  const previewTemplate = () => {
    try {
      return JSON.stringify(generateSampleData(fields), null, 2);
    } catch {
      return 'Invalid template structure';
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
      case 'object':
        return 'bg-teal-100 text-teal-700';
      case 'mixed':
        return 'bg-pink-100 text-pink-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <div className="bg-gray-50 p-6 rounded-lg">
      <h2 className="text-lg font-semibold mb-4">Template Preview</h2>
      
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
                <span className={`px-2 py-1 rounded text-xs ${getFieldTypeColor(field.type)}`}>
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
                  {field.type === 'number' && field.random && field.numberConfig && (
                    <span className="ml-1 text-xs opacity-75">
                      [{field.numberConfig.min}-{field.numberConfig.max}]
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
  );
};

export default TemplatePreview;
