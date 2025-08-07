import React from 'react';

/**
 * Field Configuration Editor Component
 * Handles the rendering of individual field configuration forms
 */

const FieldConfigEditor = ({ 
  field, 
  updateField, 
  removeField,
  renderNestedArrayConfig,
  renderObjectSchemaEditor 
}) => {
  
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
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <div className="p-4 border border-gray-200 rounded-lg bg-gray-50">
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
          {renderNestedArrayConfig && renderNestedArrayConfig(field, field.id)}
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
                    onChange={(e) => {
                      // Handle object field rename
                      if (renderObjectSchemaEditor?.renameObjectField) {
                        renderObjectSchemaEditor.renameObjectField(field.id, [], [], key, e.target.value);
                      }
                    }}
                    placeholder="Field name"
                    className="input-field text-sm"
                  />
                </div>
                <select
                  value={config.type}
                  onChange={(e) => {
                    // Handle object field type change
                    if (renderObjectSchemaEditor?.updateObjectField) {
                      renderObjectSchemaEditor.updateObjectField(field.id, [], [], key, 'type', e.target.value);
                    }
                  }}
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
                  onClick={() => {
                    // Handle object field removal
                    if (renderObjectSchemaEditor?.removeObjectField) {
                      renderObjectSchemaEditor.removeObjectField(field.id, [], [], key);
                    }
                  }}
                  className="text-xs text-red-600 hover:text-red-800"
                >
                  ✕
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => {
                // Handle adding object field
                if (renderObjectSchemaEditor?.addObjectField) {
                  renderObjectSchemaEditor.addObjectField(field.id, [], []);
                }
              }}
              className="btn-secondary text-sm"
            >
              ➕ Add Field
            </button>
          </div>
        </div>
      )}

      {/* Object Type Configuration */}
      {field.type === 'object' && renderObjectSchemaEditor && (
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
  );
};

export default FieldConfigEditor;
