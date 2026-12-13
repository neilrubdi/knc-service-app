import React, { useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ScrollViewInstance,
  KeyboardAvoidingView,
  Platform,
  Modal,
} from 'react-native';
import { Send, X, Bot } from 'lucide-react-native';
import Colors from '@/constants/colors';

interface ChatMessage {
  id: string;
  text: string;
  isBot: boolean;
  timestamp: string;
}

const FAQ_RESPONSES: Record<string, string> = {
  'booking': 'To book a service, go to the Home tab and tap "Request a Free Quote". Fill in the details and our team will get back to you with a quote. Once approved, a tradesperson will be assigned to your job.',
  'quote': 'You can request a free quote from the Home screen. Tap "Request a Free Quote", select your service type, describe what needs to be done, and submit. You will receive a reference number starting with KNC for tracking.',
  'cancel': 'To cancel a booking, please email info@kncsolutions.co.uk or contact our admin team. They have the authority to cancel, pause, or reschedule any job. You can also raise a dispute through the job details page.',
  'payment': 'Payments are handled through our secure system. You will receive an invoice once the job is completed. We accept various payment methods including bank transfer and card payments.',
  'emergency': 'For emergencies, call our 24/7 hotline at +44 7510 601301. We provide round-the-clock emergency response for urgent repairs.',
  'dispute': 'If you have an issue with a job, you can raise a dispute from the job details page. Tap "Raise a Dispute / Support" and describe the issue. Our admin team will review and respond promptly.',
  'gdpr': 'KNC Solutions is fully GDPR compliant. Your personal data is encrypted and stored securely. You can request data access, modification, or deletion at any time by emailing info@kncsolutions.co.uk.',
  'privacy': 'We take your privacy seriously. Personal details are only shared with your assigned tradesperson during active jobs. After job completion, contact details are redacted for GDPR compliance.',
  'rating': 'After a job is completed, you can rate and review your tradesperson. Your review helps maintain quality standards and assists other customers.',
  'tradesperson': 'All our tradespersons are vetted, qualified, and insured. Their certifications are verified by our admin team before they can accept jobs.',
  'account': 'You can update your profile details from the Profile tab. Tap "Edit Profile" to change your name, email, phone number, or profile picture.',
  'notification': 'You will receive notifications for job updates, quote responses, and important announcements. Check the Notifications section in your Profile tab.',
  'certificate': 'Tradespersons can upload their certifications from the Profile > Qualifications section. Certificates are reviewed and verified by our admin team.',
  'hours': 'Our standard operating hours are Monday to Friday, 8 AM to 6 PM. However, our emergency response team is available 24/7.',
  'cost': 'Costs vary depending on the service type and scope of work. Request a free quote for accurate pricing. We provide transparent, no-obligation quotes.',
};

function getBotResponse(input: string): string {
  const lower = input.toLowerCase();

  for (const [key, response] of Object.entries(FAQ_RESPONSES)) {
    if (lower.includes(key)) {
      return response;
    }
  }

  if (lower.includes('hello') || lower.includes('hi') || lower.includes('hey')) {
    return 'Hello! Welcome to KNC Solutions support. How can I help you today? You can ask about bookings, quotes, payments, disputes, emergencies, or account settings.';
  }

  if (lower.includes('thank')) {
    return 'You are welcome! Is there anything else I can help you with?';
  }

  if (lower.includes('help') || lower.includes('what can')) {
    return 'I can help you with:\n\n• Booking & scheduling queries\n• Quote requests & pricing\n• Payment information\n• Emergency contacts\n• Disputes & complaints\n• GDPR & privacy\n• Account settings\n• Tradesperson certifications\n\nFor anything else, email info@kncsolutions.co.uk or call +44 7510 601301. Just type your question!';
  }

  return 'I am not sure about that specific query. For detailed assistance, please email info@kncsolutions.co.uk or call +44 7510 601301. You can also try asking about bookings, quotes, payments, emergencies, disputes, or account settings.';
}

interface SupportChatbotProps {
  visible: boolean;
  onClose: () => void;
  userName?: string;
}

export default function SupportChatbot({ visible, onClose, userName }: SupportChatbotProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      text: `Hello${userName ? `, ${userName}` : ''}! I am the KNC Solutions support assistant. How can I help you today?\n\nYou can ask about bookings, quotes, payments, emergencies, disputes, and more.`,
      isBot: true,
      timestamp: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [input, setInput] = useState<string>('');
  const scrollRef = useRef<ScrollViewInstance>(null);

  const handleSend = useCallback(() => {
    if (!input.trim()) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      text: input.trim(),
      isBot: false,
      timestamp: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
    };

    const botResponse = getBotResponse(input.trim());
    const botMsg: ChatMessage = {
      id: `bot-${Date.now()}`,
      text: botResponse,
      isBot: true,
      timestamp: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg, botMsg]);
    setInput('');

    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 100);
  }, [input]);

  const quickActions = ['How do I book?', 'Emergency contact', 'Raise a dispute', 'Quote info'];

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.container}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.botIcon}>
                <Bot size={20} color={Colors.white} />
              </View>
              <View>
                <Text style={styles.headerTitle}>KNC Support</Text>
                <Text style={styles.headerSub}>Online</Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} testID="close-chatbot">
              <X size={20} color={Colors.gray500} />
            </TouchableOpacity>
          </View>

          <ScrollView
            ref={scrollRef}
            style={styles.messagesList}
            contentContainerStyle={styles.messagesContent}
            showsVerticalScrollIndicator={false}
          >
            {messages.map((msg) => (
              <View
                key={msg.id}
                style={[styles.messageBubble, msg.isBot ? styles.botBubble : styles.userBubble]}
              >
                {msg.isBot && (
                  <View style={styles.botAvatarSmall}>
                    <Bot size={12} color={Colors.accent} />
                  </View>
                )}
                <View style={[styles.messageContent, msg.isBot ? styles.botContent : styles.userContent]}>
                  <Text style={[styles.messageText, msg.isBot ? styles.botText : styles.userText]}>
                    {msg.text}
                  </Text>
                  <Text style={[styles.messageTime, msg.isBot ? styles.botTime : styles.userTime]}>
                    {msg.timestamp}
                  </Text>
                </View>
              </View>
            ))}
          </ScrollView>

          {messages.length <= 1 && (
            <View style={styles.quickActions}>
              {quickActions.map((action) => (
                <TouchableOpacity
                  key={action}
                  style={styles.quickActionBtn}
                  onPress={() => {
                    setInput(action);
                    setTimeout(() => {
                      const userMsg: ChatMessage = {
                        id: `user-${Date.now()}`,
                        text: action,
                        isBot: false,
                        timestamp: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
                      };
                      const botResponse = getBotResponse(action);
                      const botMsg: ChatMessage = {
                        id: `bot-${Date.now()}`,
                        text: botResponse,
                        isBot: true,
                        timestamp: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
                      };
                      setMessages((prev) => [...prev, userMsg, botMsg]);
                      setInput('');
                      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
                    }, 50);
                  }}
                >
                  <Text style={styles.quickActionText}>{action}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          <View style={styles.inputBar}>
            <TextInput
              style={styles.input}
              value={input}
              onChangeText={setInput}
              placeholder="Type your question..."
              placeholderTextColor={Colors.gray400}
              onSubmitEditing={handleSend}
              returnKeyType="send"
              testID="chatbot-input"
            />
            <TouchableOpacity
              style={[styles.sendBtn, !input.trim() && styles.sendBtnDisabled]}
              onPress={handleSend}
              disabled={!input.trim()}
              testID="chatbot-send"
            >
              <Send size={18} color={input.trim() ? Colors.white : Colors.gray400} />
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  container: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
    minHeight: '60%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray100,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  botIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.gray800,
  },
  headerSub: {
    fontSize: 12,
    color: Colors.success,
    fontWeight: '500' as const,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.gray50,
    justifyContent: 'center',
    alignItems: 'center',
  },
  messagesList: {
    flex: 1,
  },
  messagesContent: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 12,
  },
  messageBubble: {
    flexDirection: 'row',
    gap: 8,
  },
  botBubble: {
    justifyContent: 'flex-start',
  },
  userBubble: {
    justifyContent: 'flex-end',
  },
  botAvatarSmall: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: Colors.accent + '18',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
  },
  messageContent: {
    maxWidth: '80%',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  botContent: {
    backgroundColor: Colors.gray50,
    borderTopLeftRadius: 4,
  },
  userContent: {
    backgroundColor: Colors.primary,
    borderTopRightRadius: 4,
    marginLeft: 'auto',
  },
  messageText: {
    fontSize: 14,
    lineHeight: 20,
  },
  botText: {
    color: Colors.gray700,
  },
  userText: {
    color: Colors.white,
  },
  messageTime: {
    fontSize: 10,
    marginTop: 4,
  },
  botTime: {
    color: Colors.gray400,
  },
  userTime: {
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'right' as const,
  },
  quickActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  quickActionBtn: {
    backgroundColor: Colors.accent + '18',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.accent + '30',
  },
  quickActionText: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.accent,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingBottom: 30,
    borderTopWidth: 1,
    borderTopColor: Colors.gray100,
    gap: 10,
  },
  input: {
    flex: 1,
    backgroundColor: Colors.gray50,
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingVertical: 12,
    fontSize: 15,
    color: Colors.gray800,
    borderWidth: 1,
    borderColor: Colors.gray100,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendBtnDisabled: {
    backgroundColor: Colors.gray100,
  },
});
