import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Text,
  ActivityIndicator,
  SafeAreaView,
  Alert,
} from 'react-native';
import Slider from '@react-native-community/slider';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { TranscriptHistory, LoopSelection, TokenTimestamp } from '@/api/transcription/models';
import { storageService } from '@/services/storage';
import { TranscriptDisplay } from '@/components/TranscriptDisplay';
import { WebView } from 'react-native-webview';

export default function LearningScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const router = useRouter();
  const params = useLocalSearchParams();

  const [transcript, setTranscript] = useState<TranscriptHistory | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [hidePercentage, setHidePercentage] = useState(0);
  const [isHideEnabled, setIsHideEnabled] = useState(false);
  const [loopSelection, setLoopSelection] = useState<LoopSelection | undefined>();
  const [isSelectingLoop, setIsSelectingLoop] = useState(false);
  const [loopStart, setLoopStart] = useState<number | null>(null);
  const [showTranscript, setShowTranscript] = useState(true);

  const scrollViewRef = useRef<ScrollView>(null);
  const youtubePlayerId = useRef<string | null>(null);

  const transcriptId = params.id as string;
  const youtubeVideoId = params.youtubeVideoId as string;

  useEffect(() => {
    loadTranscript();
  }, [transcriptId]);

  const loadTranscript = async () => {
    try {
      setIsLoading(true);
      const data = await storageService.getTranscript(transcriptId);
      if (data) {
        setTranscript(data);
      } else {
        Alert.alert('Error', 'Failed to load transcript');
        router.back();
      }
    } catch (error) {
      console.error('Error loading transcript:', error);
      Alert.alert('Error', 'Failed to load transcript');
    } finally {
      setIsLoading(false);
    }
  };

  const handleWordPress = (word: TokenTimestamp, wordIndex: number) => {
    if (isSelectingLoop) {
      if (loopStart === null) {
        setLoopStart(wordIndex);
      } else {
        const start = Math.min(loopStart, wordIndex);
        const end = Math.max(loopStart, wordIndex);
        setLoopSelection({ startWordIndex: start, endWordIndex: end });
        setLoopStart(null);
        setIsSelectingLoop(false);
      }
    } else if (word.start !== null) {
      // Jump to word
      handlePlayFromTime(word.start);
    }
  };

  const handlePlayFromTime = (time: number) => {
    // This would control the video player
    // In a real implementation, you'd communicate with the WebView
    setCurrentTime(time);
  };

  const handleClearLoop = () => {
    setLoopSelection(undefined);
    setLoopStart(null);
    setIsSelectingLoop(false);
  };

  const youtubeEmbedHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <style>
        body { margin: 0; padding: 0; background: #000; }
        .container { width: 100%; height: 100%; }
        iframe { width: 100%; height: 100%; border: none; }
      </style>
    </head>
    <body>
      <div class="container">
        <iframe
          src="https://www.youtube.com/embed/${youtubeVideoId}?enablejsapi=1"
          allowfullscreen
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        ></iframe>
      </div>
      <script>
        var player;
        function onYouTubeIframeAPIReady() {
          var iframe = document.querySelector('iframe');
          player = new YT.Player(iframe, {
            events: {
              'onReady': onPlayerReady,
              'onStateChange': onPlayerStateChange
            }
          });
        }
        function onPlayerReady(event) {
          window.ReactNativeWebView.postMessage('player_ready');
        }
        function onPlayerStateChange(event) {
          if (player && player.getCurrentTime) {
            var currentTime = player.getCurrentTime();
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'time_update',
              time: currentTime
            }));
          }
        }
        // Load YouTube IFrame API
        var tag = document.createElement('script');
        tag.src = "https://www.youtube.com/iframe_api";
        var firstScriptTag = document.getElementsByTagName('script')[0];
        firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);
      </script>
    </body>
    </html>
  `;

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.tint} />
      </View>
    );
  }

  if (!transcript || !transcript.data) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <Text style={[styles.errorText, { color: colors.text }]}>
          Transcript data not available
        </Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={[styles.headerButton, { color: colors.tint }]}>← Back</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
          {transcript.title}
        </Text>
        <TouchableOpacity onPress={() => setShowTranscript(!showTranscript)}>
          <Text style={[styles.headerButton, { color: colors.tint }]}>
            {showTranscript ? 'Hide' : 'Show'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.videoContainer}>
        <WebView
          source={{ html: youtubeEmbedHtml }}
          style={styles.webview}
          javaScriptEnabled={true}
          onMessage={(event) => {
            try {
              const data = JSON.parse(event.nativeEvent.data);
              if (data.type === 'time_update') {
                setCurrentTime(data.time);
              }
            } catch (e) {
              console.log('Message from WebView:', event.nativeEvent.data);
            }
          }}
        />
      </View>

      {showTranscript && (
        <View style={[styles.controlsSection, { borderTopColor: colors.icon }]}>
          {/* Hide Words Controls */}
          <View style={styles.controlGroup}>
            <Text style={[styles.controlLabel, { color: colors.text }]}>Hide Words</Text>
            <TouchableOpacity
              style={[
                styles.toggleButton,
                {
                  backgroundColor: isHideEnabled ? colors.tint : colors.icon + '30',
                },
              ]}
              onPress={() => setIsHideEnabled(!isHideEnabled)}
            >
              <Text style={styles.toggleButtonText}>
                {isHideEnabled ? '✓ Enabled' : 'Disabled'}
              </Text>
            </TouchableOpacity>

            {isHideEnabled && (
              <View style={styles.sliderContainer}>
                <Text style={[styles.sliderLabel, { color: colors.text }]}>
                  Hide {hidePercentage.toFixed(0)}% of words
                </Text>
                <Slider
                  style={styles.slider}
                  minimumValue={0}
                  maximumValue={100}
                  step={5}
                  value={hidePercentage}
                  onValueChange={setHidePercentage}
                  minimumTrackTintColor={colors.tint}
                  maximumTrackTintColor={colors.icon + '40'}
                  thumbTintColor={colors.tint}
                />
              </View>
            )}
          </View>

          {/* Loop Selection Controls */}
          <View style={styles.controlGroup}>
            <Text style={[styles.controlLabel, { color: colors.text }]}>Loop Selection</Text>
            <View style={styles.loopButtonsRow}>
              <TouchableOpacity
                style={[
                  styles.controlButton,
                  {
                    backgroundColor: isSelectingLoop ? colors.tint : colors.icon + '30',
                  },
                ]}
                onPress={() => {
                  if (isSelectingLoop) {
                    setIsSelectingLoop(false);
                    setLoopStart(null);
                  } else {
                    setIsSelectingLoop(true);
                    setLoopStart(null);
                  }
                }}
              >
                <Text
                  style={[
                    styles.controlButtonText,
                    { color: isSelectingLoop ? 'white' : colors.text },
                  ]}
                >
                  {isSelectingLoop ? '✓ Selecting...' : 'Select Range'}
                </Text>
              </TouchableOpacity>

              {loopSelection && (
                <TouchableOpacity
                  style={[styles.controlButton, { backgroundColor: '#FF9800' }]}
                  onPress={handleClearLoop}
                >
                  <Text style={styles.controlButtonText}>Clear Loop</Text>
                </TouchableOpacity>
              )}
            </View>
            {loopSelection && (
              <Text style={[styles.loopInfo, { color: colors.icon }]}>
                Loop: Word {loopSelection.startWordIndex + 1} - {loopSelection.endWordIndex + 1}
              </Text>
            )}
          </View>

          {/* Transcript Display */}
          <View style={[styles.transcriptContainer, { borderTopColor: colors.icon }]}>
            <Text style={[styles.transcriptTitle, { color: colors.text }]}>Transcript</Text>
            <ScrollView
              ref={scrollViewRef}
              style={styles.transcriptScroll}
              showsVerticalScrollIndicator={true}
            >
              <TranscriptDisplay
                segments={transcript.data.segments}
                currentTime={currentTime}
                hidePercentage={isHideEnabled ? hidePercentage : 0}
                loopSelection={loopSelection}
                onWordPress={handleWordPress}
                textColor={colors.text}
                highlightColor={colors.tint}
                hiddenWordColor={colors.icon}
              />
            </ScrollView>
          </View>
        </View>
      )}
    </SafeAreaView>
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
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#ccc',
  },
  headerTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    marginHorizontal: 12,
  },
  headerButton: {
    fontSize: 14,
    fontWeight: '500',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  videoContainer: {
    height: 220,
    backgroundColor: '#000',
  },
  webview: {
    flex: 1,
  },
  controlsSection: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
    overflow: 'hidden',
  },
  controlGroup: {
    marginBottom: 16,
  },
  controlLabel: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  toggleButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  toggleButtonText: {
    color: 'white',
    fontWeight: '500',
    fontSize: 12,
  },
  sliderContainer: {
    marginTop: 12,
  },
  sliderLabel: {
    fontSize: 12,
    marginBottom: 8,
  },
  slider: {
    width: '100%',
    height: 40,
  },
  loopButtonsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  controlButton: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  controlButtonText: {
    fontWeight: '500',
    fontSize: 12,
    color: 'white',
  },
  loopInfo: {
    fontSize: 12,
    marginTop: 8,
  },
  transcriptContainer: {
    flex: 1,
    borderTopWidth: 1,
    marginTop: 12,
    paddingTop: 12,
  },
  transcriptTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 12,
  },
  transcriptScroll: {
    flex: 1,
  },
  errorText: {
    fontSize: 16,
    textAlign: 'center',
  },
});
