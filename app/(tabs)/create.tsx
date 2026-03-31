import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  ActivityIndicator,
  Image,
  StyleSheet,
  RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { TranscriptHistory } from '@/api/transcription/models';
import { storageService } from '@/services/storage';
import { transcriptionApiService } from '@/services/transcriptionApi';
import { audioDownloadService } from '@/services/audioDownload';
import { extractYouTubeVideoId, getYouTubeThumbnailUrl, isValidYouTubeUrl } from '@/utils/youtube';

export default function CreateScreen() {
  const colorScheme = useColorScheme();
  const router = useRouter();
  const colors = Colors[colorScheme ?? 'light'];

  const [transcripts, setTranscripts] = useState<TranscriptHistory[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Load transcripts on mount
  useEffect(() => {
    loadTranscripts();
  }, []);

  const loadTranscripts = useCallback(async () => {
    try {
      const data = await storageService.getAllTranscripts();
      setTranscripts(data);
    } catch (error) {
      console.error('Failed to load transcripts:', error);
    }
  }, []);

  const onRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      // Poll for status updates on all transcripts
      const updated = [...transcripts];
      for (let i = 0; i < updated.length; i++) {
        if (updated[i].status === 'processing') {
          try {
            const status = await transcriptionApiService.checkStatus(updated[i].transcriptId);
            if (status?.done) {
              const data = await transcriptionApiService.getTranscriptData(updated[i].transcriptId);
              updated[i].status = 'completed';
              updated[i].data = data;
            } else {
              updated[i].status = 'processing';
            }
            await storageService.saveTranscript(updated[i]);
          } catch (error) {
            console.error('Error checking status:', error);
          }
        }
      }
      setTranscripts(updated);
    } finally {
      setIsRefreshing(false);
    }
  }, [transcripts]);

  const handleCreateTranscript = async () => {
    setErrorMessage('');

    // Validate YouTube URL
    if (!youtubeUrl.trim()) {
      setErrorMessage('Please enter a YouTube URL');
      return;
    }

    if (!isValidYouTubeUrl(youtubeUrl)) {
      setErrorMessage('Invalid YouTube URL');
      return;
    }

    setIsLoading(true);
    try {
      const videoId = extractYouTubeVideoId(youtubeUrl);
      if (!videoId) {
        throw new Error('Could not extract video ID');
      }

      // Download audio from YouTube
      const audioPath = await audioDownloadService.downloadAudio(youtubeUrl);

      // Get thumbnail URL
      const thumbnailUrl = getYouTubeThumbnailUrl(videoId, 'high');

      // Upload for transcription
      const transcriptId = await transcriptionApiService.uploadForTranscription({
        name: `Transcript - ${new Date().toLocaleDateString()}`,
        audioFilePath: audioPath,
        youtubeUrl,
        thumbnailUrl,
        videoId,
      });

      // Delete audio file after upload
      await audioDownloadService.deleteAudio(audioPath);

      // Create transcript history record
      const newTranscript: TranscriptHistory = {
        transcriptId,
        youtubeUrl,
        youtubeVideoId: videoId,
        title: `Transcript - ${new Date().toLocaleDateString()}`,
        thumbnailUrl,
        createdAt: Date.now(),
        status: 'processing',
      };

      // Save to storage
      await storageService.saveTranscript(newTranscript);

      // Update local state
      setTranscripts([newTranscript, ...transcripts]);

      // Close modal
      setModalVisible(false);
      setYoutubeUrl('');

      // Start polling for completion
      pollForCompletion(transcriptId);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to create transcript');
      console.error('Error creating transcript:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const pollForCompletion = (transcriptId: string) => {
    const pollInterval = setInterval(async () => {
      try {
        const status = await transcriptionApiService.checkStatus(transcriptId);

        if (status?.done) {
          clearInterval(pollInterval);

          // Fetch the transcript data
          const data = await transcriptionApiService.getTranscriptData(transcriptId);

          // Update the transcript in state
          const updated = transcripts.map((t) =>
            t.transcriptId === transcriptId
              ? { ...t, status: 'completed' as const, data: data || undefined }
              : t
          );
          setTranscripts(updated);

          // Update storage
          const transcript = updated.find((t) => t.transcriptId === transcriptId);
          if (transcript) {
            await storageService.saveTranscript(transcript);
          }
        }
      } catch (error) {
        console.error('Error polling for completion:', error);
        clearInterval(pollInterval);
      }
    }, 3000);
  };

  const handleTranscriptPress = (transcript: TranscriptHistory) => {
    if (transcript.status === 'completed' && transcript.data) {
      // Navigate to learning screen with transcript data
      router.push({
        pathname: '/learning/[id]',
        params: {
          id: transcript.transcriptId,
          youtubeUrl: transcript.youtubeUrl,
          youtubeVideoId: transcript.youtubeVideoId,
          thumbnailUrl: transcript.thumbnailUrl,
        },
      });
    }
  };

  const handleDeleteTranscript = async (transcriptId: string) => {
    try {
      await storageService.deleteTranscript(transcriptId);
      setTranscripts(transcripts.filter((t) => t.transcriptId !== transcriptId));
    } catch (error) {
      console.error('Failed to delete transcript:', error);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.icon }]}>
        <Text style={[styles.title, { color: colors.text }]}>My Transcripts</Text>
        <TouchableOpacity
          style={[styles.createButton, { backgroundColor: colors.tint }]}
          onPress={() => setModalVisible(true)}
        >
          <Text style={styles.createButtonText}>+ Create</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />}
      >
        {transcripts.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={[styles.emptyText, { color: colors.text }]}>
              No transcripts yet. Create one to get started!
            </Text>
          </View>
        ) : (
          transcripts.map((transcript) => (
            <TouchableOpacity
              key={transcript.transcriptId}
              style={[styles.transcriptCard, { borderColor: colors.icon }]}
              onPress={() => handleTranscriptPress(transcript)}
              activeOpacity={0.7}
            >
              <Image
                source={{ uri: transcript.thumbnailUrl }}
                style={styles.thumbnail}
              />
              <View style={styles.cardContent}>
                <Text style={[styles.cardTitle, { color: colors.text }]}>
                  {transcript.title}
                </Text>
                <Text style={[styles.cardDate, { color: colors.icon }]}>
                  {new Date(transcript.createdAt).toLocaleDateString()}
                </Text>
                <View style={styles.statusContainer}>
                  {transcript.status === 'processing' ? (
                    <View style={styles.processingStatus}>
                      <ActivityIndicator size="small" color={colors.tint} />
                      <Text style={[styles.statusText, { color: colors.text }]}>
                        Processing...
                      </Text>
                    </View>
                  ) : transcript.status === 'completed' ? (
                    <Text style={[styles.statusText, { color: '#4CAF50' }]}>
                      ✓ Completed
                    </Text>
                  ) : (
                    <Text style={[styles.statusText, { color: '#F44336' }]}>
                      Failed
                    </Text>
                  )}
                </View>
              </View>
              <TouchableOpacity
                style={styles.deleteButton}
                onPress={() => handleDeleteTranscript(transcript.transcriptId)}
              >
                <Text style={styles.deleteButtonText}>✕</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>

      {/* Create Transcript Modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => !isLoading && setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.background }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Create New Transcript</Text>

            {errorMessage && (
              <View style={styles.errorContainer}>
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            )}

            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: colors.icon + '20',
                  color: colors.text,
                  borderColor: colors.icon,
                },
              ]}
              placeholder="Paste YouTube URL"
              placeholderTextColor={colors.icon}
              value={youtubeUrl}
              onChangeText={setYoutubeUrl}
              editable={!isLoading}
              multiline
            />

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.button, { backgroundColor: colors.icon + '30' }]}
                onPress={() => !isLoading && setModalVisible(false)}
                disabled={isLoading}
              >
                <Text style={[styles.buttonText, { color: colors.text }]}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.button,
                  { backgroundColor: colors.tint },
                  isLoading && styles.buttonDisabled,
                ]}
                onPress={handleCreateTranscript}
                disabled={isLoading}
              >
                {isLoading ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <Text style={styles.buttonText}>Create</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
  },
  createButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  createButtonText: {
    color: 'white',
    fontWeight: '600',
    fontSize: 14,
  },
  scrollView: {
    flex: 1,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    minHeight: 300,
  },
  emptyText: {
    fontSize: 16,
    textAlign: 'center',
  },
  transcriptCard: {
    flexDirection: 'row',
    margin: 12,
    borderRadius: 8,
    borderWidth: 1,
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  thumbnail: {
    width: 100,
    height: 100,
    resizeMode: 'cover',
  },
  cardContent: {
    flex: 1,
    padding: 12,
    justifyContent: 'space-between',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  cardDate: {
    fontSize: 12,
    marginBottom: 8,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  processingStatus: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusText: {
    fontSize: 12,
    marginLeft: 4,
    fontWeight: '500',
  },
  deleteButton: {
    padding: 12,
    justifyContent: 'center',
  },
  deleteButtonText: {
    fontSize: 20,
    color: '#F44336',
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    width: '85%',
    borderRadius: 12,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 16,
  },
  errorContainer: {
    backgroundColor: '#F44336',
    padding: 10,
    borderRadius: 6,
    marginBottom: 12,
  },
  errorText: {
    color: 'white',
    fontSize: 12,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
    fontSize: 14,
    maxHeight: 100,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  button: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    fontWeight: '600',
    fontSize: 14,
    color: 'white',
  },
});
