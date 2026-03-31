import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { TranscriptSegment, TokenTimestamp, LoopSelection } from '@/api/transcription/models';

interface TranscriptDisplayProps {
  segments: TranscriptSegment[];
  currentTime: number;
  hidePercentage: number;
  loopSelection?: LoopSelection;
  onWordPress?: (word: TokenTimestamp, wordIndex: number) => void;
  textColor: string;
  highlightColor: string;
  hiddenWordColor: string;
}

export const TranscriptDisplay: React.FC<TranscriptDisplayProps> = ({
  segments,
  currentTime,
  hidePercentage,
  loopSelection,
  onWordPress,
  textColor,
  highlightColor,
  hiddenWordColor,
}) => {
  // Flatten all words from all segments for easier indexing
  const allWords = useMemo(() => {
    const words: { word: TokenTimestamp; segmentIndex: number; wordIndex: number }[] = [];
    segments.forEach((segment, segIdx) => {
      segment.words.forEach((word, wordIdx) => {
        words.push({ word, segmentIndex: segIdx, wordIndex: wordIdx });
      });
    });
    return words;
  }, [segments]);

  // Determine which words should be hidden
  const hiddenIndices = useMemo(() => {
    if (hidePercentage <= 0) return new Set<number>();

    const hiddenCount = Math.ceil((allWords.length * hidePercentage) / 100);
    const hiddenSet = new Set<number>();

    // Randomly select words to hide
    const indices = Array.from({ length: allWords.length }, (_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }

    for (let i = 0; i < hiddenCount && i < indices.length; i++) {
      hiddenSet.add(indices[i]);
    }

    return hiddenSet;
  }, [hidePercentage, allWords.length]);

  // Determine if word is in loop range
  const isWordInLoop = (wordIndex: number) => {
    if (!loopSelection) return false;
    return wordIndex >= loopSelection.startWordIndex && wordIndex <= loopSelection.endWordIndex;
  };

  // Check if word is currently being spoken
  const isWordActive = (word: TokenTimestamp) => {
    if (!word.start || !word.end) return false;
    return currentTime >= word.start && currentTime <= word.end;
  };

  let wordIndex = 0;

  return (
    <View style={styles.container}>
      {segments.map((segment, segIdx) => (
        <View key={segIdx} style={styles.segment}>
          <View style={styles.segmentWords}>
            {segment.words.map((word, wordIdx) => {
              const currentWordIndex = wordIndex++;
              const isHidden = hiddenIndices.has(currentWordIndex);
              const isActive = isWordActive(word);
              const inLoop = isWordInLoop(currentWordIndex);

              return (
                <TouchableOpacity
                  key={`${segIdx}-${wordIdx}`}
                  onPress={() => onWordPress?.(word, currentWordIndex)}
                  activeOpacity={0.7}
                  style={[
                    styles.word,
                    isActive && { backgroundColor: highlightColor, paddingVertical: 4, paddingHorizontal: 6 },
                    inLoop && styles.loopWordBorder,
                  ]}
                >
                  <Text
                    style={[
                      styles.wordText,
                      {
                        color: isHidden ? hiddenWordColor : textColor,
                      },
                      isActive && styles.activeWordText,
                    ]}
                  >
                    {isHidden ? '___' : word.token}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingVertical: 12,
  },
  segment: {
    marginVertical: 8,
  },
  segmentWords: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  word: {
    paddingHorizontal: 4,
  },
  wordText: {
    fontSize: 14,
    lineHeight: 20,
  },
  activeWordText: {
    fontWeight: 'bold',
    color: 'white',
  },
  loopWordBorder: {
    borderBottomWidth: 3,
    borderBottomColor: '#FF9800',
  },
});
