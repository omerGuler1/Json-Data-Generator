import { useState, useEffect } from 'react';

const Block = ({ data, count, total, className = '' }) => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    // Trigger animation after component mounts
    const timer = setTimeout(() => setIsVisible(true), 50);
    return () => clearTimeout(timer);
  }, []);

  // Generate colors based on data type
  const getValueColor = (value) => {
    if (Array.isArray(value)) {
      return 'text-orange-600 bg-orange-50';
    } else if (value && typeof value === 'object') {
      return 'text-teal-600 bg-teal-50';
    } else if (typeof value === 'string') {
      return 'text-blue-600 bg-blue-50';
    } else if (typeof value === 'number') {
      return 'text-green-600 bg-green-50';
    } else if (typeof value === 'boolean') {
      return 'text-purple-600 bg-purple-50';
    } else if (value === null || value === undefined) {
      return 'text-gray-500 bg-gray-50';
    } else {
      return 'text-orange-600 bg-orange-50';
    }
  };

  const getKeyColor = (key) => {
    // Generate consistent color based on key name
    const colors = [
      'text-indigo-700 bg-indigo-100',
      'text-pink-700 bg-pink-100',
      'text-teal-700 bg-teal-100',
      'text-amber-700 bg-amber-100',
      'text-cyan-700 bg-cyan-100',
      'text-rose-700 bg-rose-100',
    ];
    
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
      hash = ((hash << 5) - hash + key.charCodeAt(i)) & 0xffffffff;
    }
    return colors[Math.abs(hash) % colors.length];
  };

  const formatValue = (value) => {
    if (Array.isArray(value)) {
      return formatArrayValue(value);
    } else if (value && typeof value === 'object') {
      return formatObjectValue(value);
    } else if (typeof value === 'string') {
      return `"${value}"`;
    } else if (typeof value === 'boolean') {
      return value ? 'true' : 'false';
    } else if (value === null) {
      return 'null';
    } else if (value === undefined) {
      return 'undefined';
    }
    return String(value);
  };

  const formatObjectValue = (obj) => {
    const keys = Object.keys(obj);
    if (keys.length === 0) return '{}';
    
    if (keys.length <= 3) {
      const preview = keys.map(key => `${key}: ${formatPreviewValue(obj[key])}`).join(', ');
      return `{${preview}}`;
    }
    
    const preview = keys.slice(0, 2).map(key => `${key}: ${formatPreviewValue(obj[key])}`).join(', ');
    return `{${preview}, ...+${keys.length - 2}}`;
  };

  const formatPreviewValue = (value) => {
    if (typeof value === 'string') return `"${value.substring(0, 10)}${value.length > 10 ? '...' : ''}"`;
    if (typeof value === 'number') return String(value);
    if (typeof value === 'boolean') return String(value);
    if (Array.isArray(value)) return `[${value.length}]`;
    if (value && typeof value === 'object') return '{...}';
    return String(value);
  };

  const formatArrayValue = (array, depth = 0) => {
    if (depth > 2) {
      return `[${array.length} items]`;
    }

    const maxPreviewItems = 3;
    const isNested = array.some(item => Array.isArray(item));
    
    if (isNested || array.length > maxPreviewItems) {
      const preview = array.slice(0, maxPreviewItems).map(item => {
        if (Array.isArray(item)) {
          return `[${item.length}]`;
        }
        return String(item);
      });
      
      const remaining = array.length > maxPreviewItems ? `...+${array.length - maxPreviewItems}` : '';
      return `[${preview.join(', ')}${remaining ? `, ${remaining}` : ''}]`;
    }
    
    return `[${array.join(', ')}]`;
  };

  const renderArrayValue = (value, keyName, depth = 0, maxDisplayDepth = 8) => {
    if (depth >= maxDisplayDepth) {
      return (
        <div className="px-2 py-1 rounded text-sm font-mono flex-1 text-orange-600 bg-orange-50">
          [{value.length} items - depth limit reached (max {maxDisplayDepth})]
        </div>
      );
    }

    const hasNestedArrays = value.some(item => Array.isArray(item));
    const hasObjects = value.some(item => item && typeof item === 'object' && !Array.isArray(item));
    const uniqueTypes = [...new Set(value.map(item => {
      if (Array.isArray(item)) return 'array';
      if (item && typeof item === 'object') return 'object';
      return typeof item;
    }))];
    const isMixed = uniqueTypes.length > 1;
    
    const maxItemsToShow = Math.max(1, 15 - (depth * 3)); // Show fewer items at deeper levels
    
    // Calculate nesting indicators
    const depthColors = [
      'border-l-blue-400', 'border-l-indigo-400', 'border-l-purple-400', 
      'border-l-pink-400', 'border-l-red-400', 'border-l-orange-400',
      'border-l-yellow-400', 'border-l-green-400'
    ];
    const depthColor = depthColors[depth % depthColors.length];
    
    return (
      <div className="flex-1">
        <div className={`px-2 py-1 rounded text-sm font-mono text-orange-600 bg-orange-50 mb-2 border-l-4 ${depthColor}`}>
          Array[{value.length}] 
          {isMixed && (
            <span className="ml-2 px-1 py-0.5 bg-yellow-200 text-yellow-800 text-xs rounded">
              mixed: {uniqueTypes.join('|')}
            </span>
          )}
          {hasNestedArrays && !isMixed && ' (nested)'}
          {hasObjects && !isMixed && ' (objects)'}
          {depth > 0 && (
            <span className="ml-2 text-xs opacity-70">
              depth: {depth}
            </span>
          )}
        </div>
        
        {value.length <= maxItemsToShow && (
          <div className={`ml-${Math.min(depth + 4, 12)} space-y-1`}>
            {value.map((item, index) => (
              <div key={index} className="flex items-start space-x-2 text-xs">
                <span className={`text-gray-400 w-${Math.min(8 + depth, 12)} text-right`}>
                  [{index}]
                </span>
                <div className="flex-1 min-w-0">
                  {renderValue(item, `${keyName}[${index}]`, depth + 1, maxDisplayDepth)}
                </div>
              </div>
            ))}
          </div>
        )}
        
        {value.length > maxItemsToShow && (
          <div className={`ml-${Math.min(depth + 4, 12)} text-xs text-gray-500`}>
            <div className="mb-2">
              Showing first {maxItemsToShow} of {value.length} items... 
              <span className="text-orange-600">({value.length - maxItemsToShow} hidden for performance)</span>
            </div>
            <div className="space-y-1">
              {value.slice(0, maxItemsToShow).map((item, index) => (
                <div key={index} className="flex items-start space-x-2">
                  <span className={`text-gray-400 w-${Math.min(8 + depth, 12)} text-right`}>
                    [{index}]
                  </span>
                  <div className="flex-1 min-w-0">
                    {renderValue(item, `${keyName}[${index}]`, depth + 1, maxDisplayDepth)}
                  </div>
                </div>
              ))}
            </div>
            
            {/* Expandable section for remaining items */}
            <details className="mt-2">
              <summary className="cursor-pointer text-blue-600 hover:text-blue-800">
                Show remaining {value.length - maxItemsToShow} items
              </summary>
              <div className="mt-1 space-y-1">
                {value.slice(maxItemsToShow).map((item, index) => (
                  <div key={index + maxItemsToShow} className="flex items-start space-x-2">
                    <span className={`text-gray-400 w-${Math.min(8 + depth, 12)} text-right`}>
                      [{index + maxItemsToShow}]
                    </span>
                    <div className="flex-1 min-w-0">
                      {renderValue(item, `${keyName}[${index + maxItemsToShow}]`, depth + 1, maxDisplayDepth)}
                    </div>
                  </div>
                ))}
              </div>
            </details>
          </div>
        )}

        {/* Array analysis for mixed types */}
        {depth > 0 && (isMixed || hasNestedArrays || hasObjects) && (
          <div className={`ml-${Math.min(depth + 4, 12)} mt-2 text-xs text-gray-500 bg-gray-100 p-2 rounded`}>
            <div>📊 Array Analysis:</div>
            <div>• Total items: {value.length}</div>
            <div>• Depth: {depth}</div>
            <div>• Types present: {uniqueTypes.join(', ')}</div>
            {isMixed && <div>• Mixed heterogeneous array ✨</div>}
            {hasNestedArrays && <div>• Contains {value.filter(item => Array.isArray(item)).length} nested arrays</div>}
            {hasObjects && <div>• Contains {value.filter(item => item && typeof item === 'object' && !Array.isArray(item)).length} objects</div>}
          </div>
        )}
      </div>
    );
  };

  const renderValue = (value, keyName, depth = 0, maxDisplayDepth = 8) => {
    if (Array.isArray(value)) {
      return renderArrayValue(value, keyName, depth, maxDisplayDepth);
    } else if (value && typeof value === 'object') {
      return renderObjectValue(value, keyName, depth, maxDisplayDepth);
    } else {
      return (
        <div className={`px-2 py-1 rounded text-sm font-mono flex-1 ${getValueColor(value)}`}>
          {formatValue(value)}
        </div>
      );
    }
  };

  const renderObjectValue = (obj, keyName, depth = 0, maxDisplayDepth = 8) => {
    if (depth >= maxDisplayDepth) {
      return (
        <div className="px-2 py-1 rounded text-sm font-mono flex-1 text-teal-600 bg-teal-50">
          Object - depth limit reached (max {maxDisplayDepth})
        </div>
      );
    }

    const keys = Object.keys(obj);
    
    if (keys.length === 0) {
      return (
        <div className="px-2 py-1 rounded text-sm font-mono flex-1 text-teal-600 bg-teal-50">
          {} (empty object)
        </div>
      );
    }

    const maxKeysToShow = Math.max(1, 8 - depth);
    
    // Calculate nesting indicators for objects
    const depthColors = [
      'border-l-teal-400', 'border-l-cyan-400', 'border-l-emerald-400', 
      'border-l-green-400', 'border-l-lime-400', 'border-l-yellow-400',
      'border-l-amber-400', 'border-l-orange-400'
    ];
    const depthColor = depthColors[depth % depthColors.length];
    
    return (
      <div className="flex-1">
        <div className={`px-2 py-1 rounded text-sm font-mono text-teal-600 bg-teal-50 mb-2 border-l-4 ${depthColor}`}>
          Object{keys.length > 0 && `[${keys.length} keys]`}
          {depth > 0 && (
            <span className="ml-2 text-xs opacity-70">
              depth: {depth}
            </span>
          )}
        </div>
        
        {keys.length <= maxKeysToShow && (
          <div className={`ml-${Math.min(depth + 4, 12)} space-y-1`}>
            {keys.map((key) => (
              <div key={key} className="flex items-start space-x-2 text-xs">
                <span className="text-teal-600 font-medium min-w-0 break-words">
                  {key}:
                </span>
                <div className="flex-1 min-w-0">
                  {renderValue(obj[key], `${keyName}.${key}`, depth + 1, maxDisplayDepth)}
                </div>
              </div>
            ))}
          </div>
        )}
        
        {keys.length > maxKeysToShow && (
          <div className={`ml-${Math.min(depth + 4, 12)} text-xs text-gray-500`}>
            <div className="mb-2">
              Showing first {maxKeysToShow} of {keys.length} keys... 
              <span className="text-teal-600">({keys.length - maxKeysToShow} hidden for performance)</span>
            </div>
            <div className="space-y-1">
              {keys.slice(0, maxKeysToShow).map((key) => (
                <div key={key} className="flex items-start space-x-2">
                  <span className="text-teal-600 font-medium min-w-0 break-words">
                    {key}:
                  </span>
                  <div className="flex-1 min-w-0">
                    {renderValue(obj[key], `${keyName}.${key}`, depth + 1, maxDisplayDepth)}
                  </div>
                </div>
              ))}
            </div>
            
            {/* Expandable section for remaining keys */}
            <details className="mt-2">
              <summary className="cursor-pointer text-blue-600 hover:text-blue-800">
                Show remaining {keys.length - maxKeysToShow} keys
              </summary>
              <div className="mt-1 space-y-1">
                {keys.slice(maxKeysToShow).map((key) => (
                  <div key={key} className="flex items-start space-x-2">
                    <span className="text-teal-600 font-medium min-w-0 break-words">
                      {key}:
                    </span>
                    <div className="flex-1 min-w-0">
                      {renderValue(obj[key], `${keyName}.${key}`, depth + 1, maxDisplayDepth)}
                    </div>
                  </div>
                ))}
              </div>
            </details>
          </div>
        )}

        {/* Object structure information */}
        {depth > 0 && keys.length > 3 && (
          <div className={`ml-${Math.min(depth + 4, 12)} mt-2 text-xs text-gray-500 bg-gray-100 p-2 rounded`}>
            <div>🏷️ Object Info:</div>
            <div>• Keys: {keys.length}</div>
            <div>• Depth: {depth}</div>
            <div>• Types: {[...new Set(keys.map(k => typeof obj[k]))].join(', ')}</div>
          </div>
        )}
      </div>
    );
  };

  if (!data || typeof data !== 'object') {
    return (
      <div className={`card animate-fade-in ${className}`}>
        <div className="text-red-600">Invalid data format</div>
      </div>
    );
  }

  return (
    <div 
      className={`card transition-all duration-300 transform ${
        isVisible ? 'animate-slide-up' : 'opacity-0 translate-y-4'
      } ${className}`}
    >
      {/* Header with count info */}
      {(count !== undefined && total !== undefined) && (
        <div className="flex justify-between items-center mb-4 pb-2 border-b border-gray-200">
          <span className="text-sm font-medium text-gray-600">
            Item {count} of {total}
          </span>
          <div className="flex items-center space-x-2">
            <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
            <span className="text-xs text-gray-500">Live</span>
          </div>
        </div>
      )}

      {/* JSON Data Display */}
      <div className="space-y-3">
        {Object.entries(data).map(([key, value]) => (
          <div key={key} className="flex items-start space-x-3">
            {/* Key */}
            <div className={`px-2 py-1 rounded text-xs font-medium whitespace-nowrap ${getKeyColor(key)}`}>
              {key}
            </div>
            
            {/* Separator */}
            <div className="text-gray-400 text-sm mt-1">:</div>
            
            {/* Value */}
            {renderValue(value, key)}
          </div>
        ))}
      </div>

      {/* JSON Preview */}
      <details className="mt-4">
        <summary className="text-xs text-gray-500 cursor-pointer hover:text-gray-700">
          View Raw JSON
        </summary>
        <pre className="mt-2 p-3 bg-gray-100 rounded text-xs overflow-x-auto">
          {JSON.stringify(data, null, 2)}
        </pre>
      </details>
    </div>
  );
};

export default Block; 