import React, { useEffect, useRef, useState } from "react";
import { View, Text, TextInput, TouchableOpacity, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator, Image } from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { launchImageLibraryAsync } from "expo-image-picker";
import { useTheme } from "../../src/theme/ThemeContext";
import { api } from "../../src/api/client";

interface Msg {
  id: string;
  role: string;
  content: string;
  attachmentUrl?: string | null;
  feedback?: number | null;
}

export default function ChatDetail() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ id: string }>();
  const isNew = params.id === "new";
  const [convId, setConvId] = useState<string | null>(isNew ? null : params.id);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [attachment, setAttachment] = useState<{ uri: string; name: string; type: string } | null>(null);
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    if (!isNew && params.id) {
      api.get("/ai/conversations/" + params.id).then((c) => setMessages(c.messages || [])).catch(() => {});
    }
  }, [params.id]);

  useEffect(() => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
  }, [messages, sending]);

  const pickImage = async () => {
    const res = await launchImageLibraryAsync({ quality: 0.6 });
    if (!res.canceled && res.assets && res.assets[0]) {
      const a = res.assets[0];
      setAttachment({ uri: a.uri, name: a.fileName || "photo.jpg", type: a.mimeType || "image/jpeg" });
    }
  };

  const send = async () => {
    const text = input.trim();
    if ((!text && !attachment) || sending) return;
    setInput("");
    setSending(true);

    let attachmentUrl: string | undefined;
    try {
      if (attachment) {
        const form = new FormData();
        form.append("file", { uri: attachment.uri, name: attachment.name, type: attachment.type } as any);
        const up = await api.upload("/uploads", form);
        attachmentUrl = up.url;
      }
    } catch (e: any) {
      setSending(false);
      setMessages((m) => [...m, { id: "err-" + Date.now(), role: "assistant", content: "Upload failed: " + e.message }]);
      return;
    }

    const localAtt = attachment?.uri;
    const tempUser: Msg = { id: "temp-" + Date.now(), role: "user", content: text || "(photo)", attachmentUrl: localAtt };
    setMessages((m) => [...m, tempUser]);
    setAttachment(null);

    try {
      const res = await api.post("/ai/messages", { conversationId: convId || undefined, content: text || "Please look at this photo of my car.", attachmentUrl });
      setConvId(res.conversationId);
      setMessages((m) => [...m, res.message]);
    } catch (e: any) {
      setMessages((m) => [...m, { id: "err-" + Date.now(), role: "assistant", content: "Error: " + e.message }]);
    } finally {
      setSending(false);
    }
  };

  const rate = async (id: string, value: number) => {
    if (id.startsWith("temp") || id.startsWith("err")) return;
    setMessages((m) => m.map((x) => (x.id === id ? { ...x, feedback: value } : x)));
    try {
      await api.post("/ai/messages/" + id + "/feedback", { value });
    } catch {}
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <View style={{ flexDirection: "row", alignItems: "center", padding: 16, gap: 12, borderBottomWidth: 1, borderColor: colors.border }}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </TouchableOpacity>
        <Ionicons name="sparkles" size={20} color={colors.glow2} />
        <Text style={{ color: colors.text, fontWeight: "800", fontSize: 18 }}>AI Mechanic</Text>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={80}>
        <ScrollView ref={scrollRef} contentContainerStyle={{ padding: 16 }}>
          {messages.length === 0 ? (
            <View style={{ alignItems: "center", marginTop: 40 }}>
              <Ionicons name="construct" size={40} color={colors.glow2} />
              <Text style={{ color: colors.muted, textAlign: "center", marginTop: 12, paddingHorizontal: 30 }}>
                Describe your car problem or attach a photo. For example: "My car makes a clicking sound and will not start."
              </Text>
            </View>
          ) : null}

          {messages.map((m) => {
            const mine = m.role === "user";
            return (
              <View key={m.id} style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "85%", marginBottom: 12 }}>
                <View style={{ backgroundColor: mine ? colors.glow2 : colors.card, padding: 12, borderRadius: 16, borderWidth: mine ? 0 : 1, borderColor: colors.border }}>
                  {m.attachmentUrl ? <Image source={{ uri: m.attachmentUrl }} style={{ width: 200, height: 150, borderRadius: 10, marginBottom: m.content ? 8 : 0 }} /> : null}
                  {m.content ? <Text style={{ color: mine ? colors.onPrimary : colors.text, lineHeight: 20 }}>{m.content}</Text> : null}
                </View>
                {!mine ? (
                  <View style={{ flexDirection: "row", gap: 14, marginTop: 6, marginLeft: 4 }}>
                    <TouchableOpacity onPress={() => rate(m.id, 1)}>
                      <Ionicons name={m.feedback === 1 ? "thumbs-up" : "thumbs-up-outline"} size={16} color={colors.muted} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => rate(m.id, -1)}>
                      <Ionicons name={m.feedback === -1 ? "thumbs-down" : "thumbs-down-outline"} size={16} color={colors.muted} />
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>
            );
          })}

          {sending ? (
            <View style={{ alignSelf: "flex-start", backgroundColor: colors.card, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.border, marginBottom: 12 }}>
              <ActivityIndicator color={colors.glow2} />
            </View>
          ) : null}
        </ScrollView>

        {attachment ? (
          <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingTop: 8, gap: 8 }}>
            <Image source={{ uri: attachment.uri }} style={{ width: 44, height: 44, borderRadius: 8 }} />
            <Text style={{ color: colors.muted, flex: 1 }}>Photo attached</Text>
            <TouchableOpacity onPress={() => setAttachment(null)}><Ionicons name="close-circle" size={22} color={colors.muted} /></TouchableOpacity>
          </View>
        ) : null}

        <View style={{ flexDirection: "row", alignItems: "flex-end", padding: 12, gap: 8, borderTopWidth: 1, borderColor: colors.border }}>
          <TouchableOpacity onPress={pickImage} style={{ width: 44, height: 44, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border }}>
            <Ionicons name="image" size={20} color={colors.glow2} />
          </TouchableOpacity>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Message the AI mechanic"
            placeholderTextColor={colors.muted}
            multiline
            style={{ flex: 1, color: colors.text, backgroundColor: colors.card, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10, maxHeight: 120, borderWidth: 1, borderColor: colors.border }}
          />
          <TouchableOpacity onPress={send} disabled={sending} style={{ backgroundColor: colors.glow2, width: 44, height: 44, borderRadius: 999, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="send" size={20} color={colors.onPrimary} />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}