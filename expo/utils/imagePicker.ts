import * as ImagePicker from 'expo-image-picker';
import { Alert, Platform } from 'react-native';
import { logger } from '@/utils/logger';

const debugLog: (...args: any[]) => void =
  typeof __DEV__ !== 'undefined' && __DEV__ ? console.log.bind(console) : () => {};

export interface PickedImage {
  uri: string;
  base64: string;
  width: number;
  height: number;
}

async function requestCameraPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return true;
  const { status } = await ImagePicker.requestCameraPermissionsAsync();
  if (status !== 'granted') {
    Alert.alert('Permission Required', 'Camera access is needed to take photos.');
    return false;
  }
  return true;
}

async function requestGalleryPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return true;
  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (status !== 'granted') {
    Alert.alert('Permission Required', 'Gallery access is needed to select photos.');
    return false;
  }
  return true;
}

export async function pickImageFromGallery(): Promise<PickedImage | null> {
  const hasPermission = await requestGalleryPermission();
  if (!hasPermission) return null;

  try {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.6,
      base64: true,
    });

    if (result.canceled || !result.assets?.[0]) return null;

    const asset = result.assets[0];
    const base64Data = asset.base64 ?? '';
    const dataUri = base64Data ? `data:image/jpeg;base64,${base64Data}` : asset.uri;

    debugLog('[ImagePicker] Gallery image picked, size:', Math.round((base64Data?.length ?? 0) / 1024), 'KB');

    return {
      uri: asset.uri,
      base64: dataUri,
      width: asset.width,
      height: asset.height,
    };
  } catch (err: any) {
    logger.error('[ImagePicker] Gallery error', { error: err?.message });
    Alert.alert('Error', 'Failed to pick image from gallery.');
    return null;
  }
}

export async function pickImageFromCamera(): Promise<PickedImage | null> {
  const hasPermission = await requestCameraPermission();
  if (!hasPermission) return null;

  try {
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      quality: 0.6,
      base64: true,
    });

    if (result.canceled || !result.assets?.[0]) return null;

    const asset = result.assets[0];
    const base64Data = asset.base64 ?? '';
    const dataUri = base64Data ? `data:image/jpeg;base64,${base64Data}` : asset.uri;

    debugLog('[ImagePicker] Camera image captured, size:', Math.round((base64Data?.length ?? 0) / 1024), 'KB');

    return {
      uri: asset.uri,
      base64: dataUri,
      width: asset.width,
      height: asset.height,
    };
  } catch (err: any) {
    logger.error('[ImagePicker] Camera error', { error: err?.message });
    Alert.alert('Error', 'Failed to capture image from camera.');
    return null;
  }
}

export function showImagePickerOptions(onResult: (image: PickedImage) => void): void {
  if (Platform.OS === 'web') {
    void pickImageFromGallery().then((img) => {
      if (img) onResult(img);
    });
    return;
  }

  Alert.alert(
    'Upload Photo',
    'Choose how to upload your photo',
    [
      {
        text: 'Camera',
        onPress: () => {
          void pickImageFromCamera().then((img) => {
            if (img) onResult(img);
          });
        },
      },
      {
        text: 'Gallery',
        onPress: () => {
          void pickImageFromGallery().then((img) => {
            if (img) onResult(img);
          });
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]
  );
}
