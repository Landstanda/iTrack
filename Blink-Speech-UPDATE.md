# Blink-Speech to Eye-Tracking Image Grid App: Implementation Plan

## 🎯 Executive Summary

Transform the existing Blink-Speech application into a child-friendly eye-tracking communication tool that displays images in a responsive grid and tracks gaze patterns for non-verbal children. The app will leverage the existing WebGazer and MediaPipe facial landmarks while replacing text-based gestures with image selection via dwell time.

## 🔍 Dwell-Time Selection Algorithm

### Core Algorithm
```typescript
interface DwellConfig {
  minDwellTime: number;      // Base time required for selection (1.5-2.0s)
  entryRadius: number;       // Initial target acquisition radius (larger)
  exitRadius: number;        // Must exceed this to reset dwell (smaller)
  smoothingWindow: number;   // Moving average window (250-400ms)
  confidenceThreshold: number; // Min confidence to count dwell time
  cooldownPeriod: number;    // Time before next selection (1000ms)
}

interface GazePoint {
  x: number;
  y: number;
  confidence: number;
  timestamp: number;
}

interface DwellState {
  targetId: string | null;
  dwellProgress: number;     // 0.0 to 1.0
  dwellStartTime: number;
  lastGazePoint: GazePoint;
}
```

### Selection Process
1. **Gaze Smoothing**
   - Maintain rolling window of last N gaze points (250-400ms)
   - Apply exponential weighted moving average (EWMA)
   - Weight by confidence scores from MediaPipe
   
2. **Target Detection**
   - Check if smoothed gaze point is within any image tile's bounds
   - Use larger entry radius for initial acquisition
   - Require smaller exit radius to reset dwell
   
3. **Dwell Accumulation**
   - Only accumulate time when confidence > threshold
   - Reset progress if gaze exits exit radius
   - Scale progress 0.0 to 1.0 based on minDwellTime
   
4. **Selection Trigger**
   - Fire selection when dwellProgress reaches 1.0
   - Enter cooldown period
   - Emit selection event with target ID

### Visual Feedback
- Colored ring around current target
- Ring fills clockwise to show dwell progress
- Ring color shifts through spectrum based on session time
- Subtle glow effect on active target

## 🏗️ Component Architecture

### Core Components to Create/Modify

#### 1. **ImageGrid Component** (New)
- **Purpose**: Responsive grid displaying images instead of text gestures
- **Features**:
  - Dynamic layout based on device type (2 images on phone, 4-9 on tablet/desktop)
  - Minimum tile size 88px for touch targets
  - Consistent gutters (16px default)
  - Dwell progress ring overlay
  - Image preloading and caching

#### 2. **ParentSetup Component** (New)
- **Purpose**: Main menu for parents to configure sessions
- **Features**:
  - Local image folder selection
  - Grid layout configuration (columns/rows toggles)
  - Image upload interface (Fly.io/Cloudinary/Local)
  - Dwell time configuration
  - Session start button

#### 3. **GazeTracker Component** (Modified from existing)
- **Purpose**: Track gaze duration and visualization
- **Features**:
  - Dwell time detection (configurable 1.5-3.0s)
  - Time-based color ring visualization
  - MediaPipe facial landmarks integration
  - Confidence-based smoothing

#### 4. **SessionControls Component** (New)
- **Purpose**: Three-button control panel (Menu, Reset, Visualize)
- **Features**:
  - Menu: Return to parent setup
  - Reset: Clear current session data
  - Visualize: Toggle gaze ring visualization

#### 5. **ImageManager Component** (New)
- **Purpose**: Handle image storage and retrieval
- **Features**:
  - Multi-backend support:
    - Fly.io volume storage (primary)
    - Cloudinary integration (alternative)
    - Local device storage (offline/mobile)
  - Folder-based organization
  - Image format optimization

### Storage Strategy

#### Primary: Fly.io Volumes
```bash
# Volume setup
fly volumes create image_storage --size 2gb
```

#### Alternative: Cloudinary
```typescript
interface CloudinaryConfig {
  cloud_name: string;
  api_key: string;
  api_secret: string;
}
```

#### Offline/Mobile: Local Storage
```typescript
interface LocalStorageStrategy {
  // Store image metadata and paths
  saveImageMetadata(folder: string, images: ImageMetadata[]): void;
  // Access device file system API
  getImageFromDevice(path: string): Promise<Blob>;
}
```

## 📋 Three-Phase Implementation Path

### Phase 1: Core Functionality (2-3 days)
**Goal**: Basic image grid with dwell selection

1. **Image Grid & Storage**
   - Basic grid layout
   - Fly.io volume setup
   - Local storage fallback
   - Image upload/retrieval

2. **Dwell Selection**
   - Implement core algorithm
   - Basic visual feedback
   - Confidence-based smoothing

3. **Parent Setup**
   - Simple folder selection
   - Grid size configuration
   - Dwell time settings

### Phase 2: Enhanced Features (2-3 days)
**Goal**: Robust selection and storage

1. **Advanced Selection**
   - Tune dwell algorithm
   - Add color ring visualization
   - Improve confidence handling

2. **Storage Options**
   - Cloudinary integration
   - Mobile storage optimization
   - Offline mode support

3. **Session Management**
   - Basic analytics
   - Session persistence
   - Error recovery

### Phase 3: Polish & Optimization (2-3 days)
**Goal**: Production-ready system

1. **Performance**
   - MediaPipe optimization
   - Image loading improvements
   - Battery usage optimization

2. **UI/UX Polish**
   - Child-friendly styling
   - Responsive improvements
   - Error handling

## 🎯 Revised Success Metrics

### Technical Metrics
- **Gaze Selection Accuracy**: >80% in optimal conditions
- **Selection Time**: 1.5-3.0s including dwell
- **Image Load Time**: <1.5s for grid display
- **Battery Impact**: <20% additional drain

### User Experience
- **Setup Time**: <3 minutes for parent configuration
- **Selection Success**: >80% successful selections
- **False Positives**: <10% accidental selections
- **Grid Sizes**: 2x2 (phone) to 3x3 (tablet/desktop)

## 🔧 Technical Implementation Notes

### MediaPipe Integration
- Use facial landmarks for higher precision
- Skip full face mesh when possible
- Maintain 15-20 FPS target
- Implement confidence thresholds

### Storage Implementation
```typescript
interface StorageStrategy {
  type: 'fly' | 'cloudinary' | 'local';
  uploadImage(file: File, folder: string): Promise<string>;
  getImage(path: string): Promise<Blob>;
  listFolders(): Promise<string[]>;
  getImagesInFolder(folder: string): Promise<ImageMetadata[]>;
}
```

### Mobile-Specific Features
- File system API for local storage
- Folder bookmarking
- Offline image caching
- Battery-conscious processing

This plan provides a robust foundation for transforming Blink-Speech into a child-friendly eye-tracking tool, with clear technical specifications and implementation paths.