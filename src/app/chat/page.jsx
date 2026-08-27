import { ChatApp } from "@/components/chat/chat-app";

export const metadata = {
  title: "Astra Console — Chat with Cloud & Local Models",
  description:
    "One conversation, two interchangeable brains: route each prompt through OpenRouter cloud models or a sovereign local model, with the same harness underneath.",
};

export default function ChatPage() {
  return <ChatApp />;
}
