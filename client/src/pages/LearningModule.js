import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import axios from 'axios';
import { ErrorState } from '../components/StateViews';

function LearningModule() {
  const { id } = useParams();
  const [module, setModule] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchModule = useCallback(() => {
    setLoading(true);
    setError(null);
    axios.get(`/api/learning/modules/${id}`)
      .then(res => {
        setModule(res.data);
        setLoading(false);
      })
      .catch(() => {
        setError('We couldn\'t load this module. It may not exist, or the connection dropped.');
        setLoading(false);
      });
  }, [id]);

  useEffect(() => { fetchModule(); }, [fetchModule]);

  if (loading) {
    return (
      <div className="page-loader">
        <div className="loader-ring"></div>
        <p>Loading module...</p>
      </div>
    );
  }
  if (error || !module) {
    return (
      <div className="learning-content">
        <Link to="/learning" className="back-link">
          <ArrowLeft size={16} /> Back to Modules
        </Link>
        <ErrorState
          title="Module unavailable"
          message={error || 'This module could not be found.'}
          onRetry={fetchModule}
        />
      </div>
    );
  }

  const diffClass = module.difficulty === 'All Levels' ? 'All' : module.difficulty;

  return (
    <motion.div
      className="learning-content"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <Link to="/learning" className="back-link">
        <ArrowLeft size={16} /> Back to Modules
      </Link>
      <h1>{module.title}</h1>
      <span className={`difficulty-tag module-difficulty ${diffClass}`}>{module.difficulty}</span>

      {module.content?.sections?.map((section, idx) => (
        <motion.div
          className="content-section"
          key={idx}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: idx * 0.1 }}
        >
          <h2>{section.title}</h2>
          <div className="body">{section.body}</div>
        </motion.div>
      ))}
    </motion.div>
  );
}

export default LearningModule;
