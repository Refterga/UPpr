import React, { useState, useEffect } from 'react';
import './Voting.css';

function Voting({ socket, roomId, userName, isHost }) {
  const [votes, setVotes] = useState([]);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newVoteQuestion, setNewVoteQuestion] = useState('');
  const [newVoteOptions, setNewVoteOptions] = useState(['', '']);
  const [userVotes, setUserVotes] = useState({}); // Отслеживание голосов пользователя

  useEffect(() => {
    const requestVotes = () => {
      if (socket && socket.connected) {
        console.log('Requesting votes for room:', roomId);
        socket.emit('votes-request', { roomId });
      }
    };

    // Запрашиваем существующие голосования при подключении
    if (socket) {
      if (socket.connected) {
        requestVotes();
      }
      
      // Также запрашиваем при подключении к сокету
      socket.on('connect', requestVotes);
    }

    socket.on('votes-list', (votesList) => {
      console.log('Received votes list:', votesList);
      setVotes(votesList || []);
    });

    socket.on('vote-created', (vote) => {
      setVotes(prev => {
        // Проверяем, нет ли уже такого голосования
        if (prev.find(v => v.id === vote.id)) {
          return prev;
        }
        return [...prev, vote];
      });
    });

    socket.on('vote-updated', (updatedVote) => {
      setVotes(prev => 
        prev.map(vote => vote.id === updatedVote.id ? updatedVote : vote)
      );
    });

    return () => {
      socket.off('connect', requestVotes);
      socket.off('votes-list');
      socket.off('vote-created');
      socket.off('vote-updated');
    };
  }, [socket, roomId]);

  const handleCreateVote = (e) => {
    e.preventDefault();
    if (!newVoteQuestion.trim()) {
      alert('Введите вопрос для голосования');
      return;
    }
    const options = newVoteOptions.filter(opt => opt.trim());
    if (options.length < 2) {
      alert('Добавьте минимум 2 варианта ответа');
      return;
    }

    socket.emit('vote-create', {
      roomId,
      question: newVoteQuestion.trim(),
      options: options
    });

    setNewVoteQuestion('');
    setNewVoteOptions(['', '']);
    setShowCreateForm(false);
  };

  const handleAddOption = () => {
    setNewVoteOptions([...newVoteOptions, '']);
  };

  const handleOptionChange = (index, value) => {
    const updated = [...newVoteOptions];
    updated[index] = value;
    setNewVoteOptions(updated);
  };

  const handleVote = (voteId, optionIndex) => {
    if (userVotes[voteId] !== undefined) {
      return; // Уже проголосовали, просто игнорируем
    }

    if (!socket || !socket.connected) {
      console.error('Socket not connected');
      return;
    }

    socket.emit('vote-submit', {
      roomId,
      voteId,
      optionIndex
    });

    setUserVotes(prev => ({ ...prev, [voteId]: optionIndex }));
  };

  const getTotalVotes = (vote) => {
    return vote.options.reduce((sum, opt) => sum + opt.votes, 0);
  };

  const getPercentage = (votes, total) => {
    if (total === 0) return 0;
    return Math.round((votes / total) * 100);
  };

  return (
    <div className="voting-container">
      {isHost && (
        <div className="voting-header">
          <button 
            onClick={() => setShowCreateForm(!showCreateForm)}
            className="btn-create-vote"
          >
            {showCreateForm ? 'Отмена' : '+ Создать голосование'}
          </button>
        </div>
      )}

      {showCreateForm && (
        <form className="create-vote-form" onSubmit={handleCreateVote}>
          <h3>Создать голосование</h3>
          <input
            type="text"
            value={newVoteQuestion}
            onChange={(e) => setNewVoteQuestion(e.target.value)}
            placeholder="Вопрос для голосования"
            className="vote-question-input"
            required
          />
          <div className="vote-options">
            <label>Варианты ответа:</label>
            {newVoteOptions.map((option, index) => (
              <input
                key={index}
                type="text"
                value={option}
                onChange={(e) => handleOptionChange(index, e.target.value)}
                placeholder={`Вариант ${index + 1}`}
                className="vote-option-input"
              />
            ))}
            <button 
              type="button"
              onClick={handleAddOption}
              className="btn-add-option"
            >
              + Добавить вариант
            </button>
          </div>
          <button type="submit" className="btn-submit-vote">
            Создать голосование
          </button>
        </form>
      )}

      <div className="votes-list">
        {votes.length === 0 ? (
          <div className="votes-empty">
            <p>Пока нет активных голосований</p>
            {isHost && <p>Создайте первое голосование!</p>}
          </div>
        ) : (
          votes.map((vote) => {
            const totalVotes = getTotalVotes(vote);
            const hasVoted = userVotes[vote.id] !== undefined;

            return (
              <div key={vote.id} className="vote-card">
                <h3 className="vote-question">{vote.question}</h3>
                <div className="vote-options-list">
                  {vote.options.map((option, index) => {
                    const percentage = getPercentage(option.votes, totalVotes);
                    return (
                      <div key={index} className="vote-option">
                        <div className="vote-option-header">
                          <button
                            onClick={() => handleVote(vote.id, index)}
                            disabled={hasVoted}
                            className={`vote-btn ${hasVoted ? 'disabled' : ''} ${
                              userVotes[vote.id] === index ? 'selected' : ''
                            }`}
                          >
                            {option.text}
                          </button>
                          {hasVoted && (
                            <span className="vote-count">
                              {option.votes} ({percentage}%)
                            </span>
                          )}
                        </div>
                        {hasVoted && (
                          <div className="vote-bar">
                            <div 
                              className="vote-bar-fill"
                              style={{ width: `${percentage}%` }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                {hasVoted && (
                  <div className="vote-total">
                    Всего голосов: {totalVotes}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default Voting;

