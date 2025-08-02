import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Input from './components/Input';
import NewTemplate from './components/NewTemplate';
import EditTemplates from './components/EditTemplates';

function App() {
  return (
    <Router>
      <div className="App">
        <Routes>
          <Route path="/" element={<Input />} />
          <Route path="/new" element={<NewTemplate />} />
          <Route path="/edit" element={<EditTemplates />} />
        </Routes>
      </div>
    </Router>
  );
}

export default App; 