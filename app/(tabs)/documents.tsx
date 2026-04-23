import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { LogoHeader } from '../../components/LogoHeader';
import { ScreenBackground } from '../../components/ScreenBackground';
import { Card } from '../../components/Card';
import { ThemedText } from '../../components/themed-text';
import { supabase } from "../../lib/supabase";

type Employee = {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
};

type EmployeeDocumentRequest = {
  id: string;
  document_type: "drivers_license" | "construction_ticket";
  status: "requested" | "submitted" | "approved" | "rejected";
  request_note: string | null;
  requested_at: string;
  submitted_at: string | null;
  reviewed_at: string | null;
  document_url: string | null;
  submit_note: string | null;
};

const BUCKET_NAME = "employee-documents";

function documentTypeLabel(type: "drivers_license" | "construction_ticket") {
  return type === "drivers_license" ? "Driver's Licence" : "Construction Ticket";
}

function formatDateTime(value: string | null) {
  if (!value) return "-";
  return new Date(value).toLocaleString();
}

function getLatestRequests(requests: EmployeeDocumentRequest[]) {
  const seen = new Set<string>();
  return requests.filter((request) => {
    if (seen.has(request.document_type)) return false;
    seen.add(request.document_type);
    return true;
  });
}

export default function DocumentsScreen() {
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [requests, setRequests] = useState<EmployeeDocumentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadingRequestId, setUploadingRequestId] = useState<string | null>(null);
  const [openingRequestId, setOpeningRequestId] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [])
  );

  async function loadData() {
    setLoading(true);

    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();

      if (userError || !userData.user?.id || !userData.user.email) {
        setEmployee(null);
        setRequests([]);
        setLoading(false);
        return;
      }

      const userId = userData.user.id;
      const email = userData.user.email;

      let linkedEmployee: Employee | null = null;

      const { data: byUserId } = await supabase
        .from("employees")
        .select("id, email, first_name, last_name")
        .eq("user_id", userId)
        .maybeSingle();

      if (byUserId) {
        linkedEmployee = byUserId as Employee;
      } else {
        const { data: byEmail } = await supabase
          .from("employees")
          .select("id, email, first_name, last_name")
          .eq("email", email)
          .maybeSingle();
        linkedEmployee = (byEmail as Employee | null) || null;
      }

      if (!linkedEmployee) {
        setEmployee(null);
        setRequests([]);
        setLoading(false);
        return;
      }

      setEmployee(linkedEmployee);

      const { data: requestRows, error: requestError } = await supabase
        .from("employee_document_requests")
        .select(
          "id, document_type, status, request_note, requested_at, submitted_at, reviewed_at, document_url, submit_note"
        )
        .eq("employee_id", linkedEmployee.id)
        .order("requested_at", { ascending: false });

      if (requestError) {
        throw requestError;
      }

      setRequests((requestRows || []) as EmployeeDocumentRequest[]);
    } catch (error: any) {
      Alert.alert("Load failed", error?.message || "Failed to load document requests.");
      setRequests([]);
    } finally {
      setLoading(false);
    }
  }

  async function uploadForRequest(request: EmployeeDocumentRequest) {
    if (!employee?.id) {
      Alert.alert("Missing employee", "This account is not linked to an employee record yet.");
      return;
    }

    setUploadingRequestId(request.id);

    try {
      const result = await DocumentPicker.getDocumentAsync({
        multiple: false,
        copyToCacheDirectory: true,
        type: ["image/*", "application/pdf"],
      });

      if (result.canceled || !result.assets?.length) {
        return;
      }

      const asset = result.assets[0];
      await uploadAssetForRequest(request, {
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType,
      });

      Alert.alert("Upload complete", `${documentTypeLabel(request.document_type)} uploaded.`);
      await loadData();
    } catch (error: any) {
      Alert.alert("Upload failed", error?.message || "Failed to upload document.");
    } finally {
      setUploadingRequestId(null);
    }
  }

  async function pickImageFromGallery(request: EmployeeDocumentRequest) {
    if (!employee?.id) {
      Alert.alert("Missing employee", "This account is not linked to an employee record yet.");
      return;
    }

    setUploadingRequestId(request.id);

    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert("Permission needed", "Photo library access is required to pick gallery images.");
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 0.9,
      });

      if (result.canceled || !result.assets?.length) {
        return;
      }

      const asset = result.assets[0];
      await uploadAssetForRequest(request, {
        uri: asset.uri,
        name: asset.fileName || `gallery-${Date.now()}.jpg`,
        mimeType: asset.mimeType || "image/jpeg",
      });

      Alert.alert("Upload complete", `${documentTypeLabel(request.document_type)} uploaded.`);
      await loadData();
    } catch (error: any) {
      Alert.alert("Upload failed", error?.message || "Failed to upload photo from gallery.");
    } finally {
      setUploadingRequestId(null);
    }
  }

  async function uploadAssetForRequest(
    request: EmployeeDocumentRequest,
    asset: { uri: string; name?: string | null; mimeType?: string | null }
  ) {
    if (!employee?.id) throw new Error("Missing employee record");

    const response = await fetch(asset.uri);
    const arrayBuffer = await response.arrayBuffer();
    const safeFileName = (asset.name || `document-${Date.now()}`)
      .replace(/[^a-zA-Z0-9._-]/g, "-")
      .toLowerCase();
    const filePath = `${employee.id}/${request.document_type}/${Date.now()}-${safeFileName}`;

    const { error: uploadError } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(filePath, arrayBuffer, {
        contentType: asset.mimeType || "application/octet-stream",
        upsert: true,
      });

    if (uploadError) {
      throw uploadError;
    }

    const nowIso = new Date().toISOString();
    const { error: updateError } = await supabase
      .from("employee_document_requests")
      .update({
        status: "submitted",
        submitted_at: nowIso,
        document_url: filePath,
        submit_note: asset.name || safeFileName,
      })
      .eq("id", request.id);

    if (updateError) {
      throw updateError;
    }
  }

  async function openUploadedFile(request: EmployeeDocumentRequest) {
    if (!request.document_url) {
      Alert.alert("No file", "No uploaded file found for this request.");
      return;
    }

    setOpeningRequestId(request.id);

    try {
      const { data, error } = await supabase.storage
        .from(BUCKET_NAME)
        .createSignedUrl(request.document_url, 60 * 10, { download: true });

      if (error || !data?.signedUrl) {
        throw error || new Error("Failed to open document.");
      }

      await Linking.openURL(data.signedUrl);
    } catch (error: any) {
      Alert.alert("Open failed", error?.message || "Failed to open document.");
    } finally {
      setOpeningRequestId(null);
    }
  }

  const latestRequests = getLatestRequests(requests);

  return (
    <ScreenBackground>
    <ScrollView style={[styles.container, { backgroundColor: 'transparent' }]} contentContainerStyle={styles.contentContainer}>
      <LogoHeader />
      <ThemedText type="title" style={styles.title}>Documents</ThemedText>
      <Card style={styles.card}>
        <ThemedText type="subtitle" style={styles.sectionTitle}>Requested Documents</ThemedText>
        <ThemedText style={styles.helpText}>
          Upload the documents your admin requested. PDF or image files are accepted.
        </ThemedText>
      </Card>
      {loading ? (
        <Card style={styles.card}>
          <ThemedText style={styles.cardText}>Loading document requests...</ThemedText>
        </Card>
      ) : latestRequests.length === 0 ? (
        <Card style={styles.card}>
          <ThemedText style={styles.cardText}>No document requests right now.</ThemedText>
        </Card>
      ) : (
        latestRequests.map((request) => {
          const canUpload = request.status === "requested" || request.status === "rejected";
          return (
            <Card key={request.id} style={styles.card}>
              <ThemedText type="subtitle" style={styles.requestTitle}>{documentTypeLabel(request.document_type)}</ThemedText>
              <ThemedText style={styles.statusText}>Status: {request.status}</ThemedText>
              <ThemedText style={styles.cardText}>Requested: {formatDateTime(request.requested_at)}</ThemedText>
              {!!request.request_note && (
                <ThemedText style={styles.cardText}>Admin note: {request.request_note}</ThemedText>
              )}
              {!!request.submit_note && (
                <ThemedText style={styles.cardText}>Uploaded file: {request.submit_note}</ThemedText>
              )}
              {request.submitted_at && (
                <ThemedText style={styles.cardText}>Submitted: {formatDateTime(request.submitted_at)}</ThemedText>
              )}
              {request.reviewed_at && (
                <ThemedText style={styles.cardText}>Reviewed: {formatDateTime(request.reviewed_at)}</ThemedText>
              )}

              <View style={styles.buttonRow}>
                {canUpload && (
                  <TouchableOpacity
                    style={[styles.primaryButton, uploadingRequestId === request.id ? styles.disabledButton : null]}
                    onPress={() => uploadForRequest(request)}
                    disabled={uploadingRequestId === request.id}
                  >
                    <ThemedText style={styles.primaryButtonText}>
                      {uploadingRequestId === request.id ? "Uploading..." : "Upload Document"}
                    </ThemedText>
                  </TouchableOpacity>
                )}

                {canUpload && (
                  <TouchableOpacity
                    style={[styles.secondaryButton, uploadingRequestId === request.id ? styles.disabledLightButton : null]}
                    onPress={() => pickImageFromGallery(request)}
                    disabled={uploadingRequestId === request.id}
                  >
                    <ThemedText style={styles.secondaryButtonText}>
                      {uploadingRequestId === request.id ? "Uploading..." : "Pick from Gallery"}
                    </ThemedText>
                  </TouchableOpacity>
                )}

                {!!request.document_url && (
                  <TouchableOpacity
                    style={[styles.secondaryButton, openingRequestId === request.id ? styles.disabledLightButton : null]}
                    onPress={() => openUploadedFile(request)}
                    disabled={openingRequestId === request.id}
                  >
                    <ThemedText style={styles.secondaryButtonText}>
                      {openingRequestId === request.id ? "Opening..." : "Open Uploaded File"}
                    </ThemedText>
                  </TouchableOpacity>
                )}
              </View>
            </Card>
          );
        })
      )}
    </ScrollView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f7f7f7",
  },
  contentContainer: {
    padding: 20,
    paddingBottom: 40,
  },
  title: {
    textAlign: "center",
    fontSize: 20,
    marginBottom: 16,
    color: "#111",
    fontWeight: "600",
  },
  card: {
    backgroundColor: "#fff",
    padding: 20,
    borderRadius: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#e5e5e5",
  },
  sectionTitle: {
    fontWeight: "700",
    marginBottom: 8,
    color: "#111",
    fontSize: 16,
  },
  helpText: {
    color: "#4b5563",
    fontSize: 14,
    lineHeight: 20,
  },
  requestTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111",
    marginBottom: 8,
  },
  statusText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1f2937",
    textTransform: "capitalize",
    marginBottom: 4,
  },
  cardText: {
    marginTop: 4,
    color: "#444",
    fontSize: 14,
  },
  buttonRow: {
    marginTop: 14,
    gap: 10,
  },
  primaryButton: {
    backgroundColor: "#000",
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 15,
  },
  secondaryButton: {
    backgroundColor: "#fff",
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#d1d5db",
  },
  secondaryButtonText: {
    color: "#111",
    fontWeight: "700",
    fontSize: 15,
  },
  disabledButton: {
    backgroundColor: "#a3a3a3",
  },
  disabledLightButton: {
    backgroundColor: "#f3f4f6",
  },
});