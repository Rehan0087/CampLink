import { useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import { Send, X, User, Users, Hash } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import API_BASE_URL from '../api/config';

const Chat = ({ channelId, activityId, friendId, onClose, title }) => {
    const { user } = useAuth();
    const [messages, setMessages] = useState([]);
    const [newMessage, setNewMessage] = useState('');
    const [loading, setLoading] = useState(true);
    const scrollRef = useRef(null);

    const fetchMessages = useCallback(async () => {
        try {
            const token = localStorage.getItem('token');
            const endpoint = channelId
                ? `${API_BASE_URL}/channels/${channelId}/messages`
                : activityId
                    ? `${API_BASE_URL}/messages/activity/${activityId}`
                    : `${API_BASE_URL}/messages/friend/${friendId}`;

            const res = await axios.get(endpoint, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setMessages(res.data);
            setLoading(false);
        } catch (err) {
            console.error('Error fetching messages:', err);
        }
    }, [activityId, friendId, channelId]);

    useEffect(() => {
        const kickoff = setTimeout(() => {
            fetchMessages();
        }, 0);
        const interval = setInterval(fetchMessages, 3000); // Poll for new messages every 3s
        return () => {
            clearTimeout(kickoff);
            clearInterval(interval);
        };
    }, [fetchMessages]);

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [messages]);

    const sendMessage = async (e) => {
        e.preventDefault();
        if (!newMessage.trim()) return;

        try {
            const token = localStorage.getItem('token');
            if (channelId) {
                await axios.post(`${API_BASE_URL}/channels/${channelId}/messages`, {
                    content: newMessage
                }, {
                    headers: { Authorization: `Bearer ${token}` }
                });
            } else {
                await axios.post(`${API_BASE_URL}/messages`, {
                    activity_id: activityId,
                    receiver_id: friendId,
                    content: newMessage
                }, {
                    headers: { Authorization: `Bearer ${token}` }
                });
            }
            setNewMessage('');
            fetchMessages();
        } catch (err) {
            console.error('Error sending message:', err);
        }
    };

    return (
        <div className="flex flex-col h-[500px] w-full max-w-md glass border border-white/10 rounded-2xl shadow-2xl overflow-hidden animate-scale-in">
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-white/10 bg-white/5">
                <div className="flex items-center gap-3">
                    <div className="p-2 bg-primary/20 rounded-lg text-primary">
                        {channelId ? <Hash size={20} /> : activityId ? <Users size={20} /> : <User size={20} />}
                    </div>
                    <div>
                        <h3 className="font-bold text-sm">{title || 'Chat'}</h3>
                        <p className="text-[10px] text-text-muted">
                            {channelId ? 'Channel' : activityId ? 'Group Chat' : 'Direct Message'}
                        </p>
                    </div>
                </div>
                {onClose && (
                    <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-full transition-colors text-text-muted hover:text-text-main">
                        <X size={20} />
                    </button>
                )}
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar" ref={scrollRef}>
                {loading ? (
                    <div className="flex items-center justify-center h-full text-text-muted text-sm">Loading messages...</div>
                ) : messages.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-text-muted opacity-70 space-y-2">
                        <Send size={40} className="rotate-12 mb-2" />
                        <p className="text-sm">No messages yet. Say hi!</p>
                    </div>
                ) : (
                    messages.map((m) => (
                        <div key={m.id} className={`flex flex-col ${m.sender_id === user.id ? 'items-end' : 'items-start'}`}>
                            <div className="flex items-center gap-2 mb-1 px-1">
                                <span className="text-[10px] font-medium text-text-muted">
                                    {m.sender_id === user.id ? 'You' : m.sender_name}
                                </span>
                                <span className="text-[10px] text-text-muted/70">
                                    {new Date(m.timestamp || m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                            </div>
                            <div className={`max-w-[85%] px-4 py-2 rounded-2xl text-sm ${m.sender_id === user.id
                                ? 'bg-primary text-white rounded-tr-none shadow-lg shadow-primary/20'
                                : 'bg-surface/70 text-text-main rounded-tl-none border border-white/10'
                                }`}>
                                {m.content}
                            </div>
                        </div>
                    ))
                )}
            </div>

            {/* Input */}
            <form onSubmit={sendMessage} className="p-4 border-t border-white/10 bg-white/5 flex gap-2">
                <input
                    type="text"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder="Type a message..."
                    className="input-field flex-1"
                />
                <button
                    type="submit"
                    disabled={!newMessage.trim()}
                    className="p-2 bg-primary hover:bg-primary/90 disabled:opacity-50 text-white rounded-xl transition-all active:scale-95 shadow-lg shadow-primary/25 border border-white/10"
                >
                    <Send size={20} />
                </button>
            </form>
        </div>
    );
};

export default Chat;
