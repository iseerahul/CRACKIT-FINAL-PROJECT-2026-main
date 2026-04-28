import React, { useRef, useEffect, useState } from 'react';
import { Camera, CameraOff, BrainCircuit } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FaceMesh } from '@mediapipe/face_mesh';

interface CameraPreviewProps {
  isActive: boolean;
  onMetricsUpdate?: (metrics: { 
    confidence: number; 
    pauses: number; 
    fumbling: number; 
    isUserDetected: boolean;
    focus: number;
    eyeContact: number;
  }) => void;
}

export const CameraPreview: React.FC<CameraPreviewProps> = ({ isActive, onMetricsUpdate }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const faceMeshRef = useRef<FaceMesh | null>(null);
  const engineActiveRef = useRef(false);
  
  const metricsRef = useRef({
    energyHistory: [] as number[],
    silenceStart: null as number | null,
    pauseCount: 0,
    lastUpdate: Date.now(),
    lastLandmarks: null as any,
    headJitter: 0,
    eyeContactScore: 0.8,
    focusScore: 0.8,
  });

  const [isUserDetected, setIsUserDetected] = useState(false);
  const [mlStatus, setMlStatus] = useState<'loading' | 'active' | 'error'>('loading');

  useEffect(() => {
    let isMounted = true;

    // Initialize MediaPipe FaceMesh
    const initML = async () => {
      try {
        const fm = new FaceMesh({
          locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`,
        });

        fm.setOptions({
          maxNumFaces: 1,
          refineLandmarks: true,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });

        fm.onResults((results) => {
          if (!isMounted) return;
          
          if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
            setIsUserDetected(true);
            const landmarks = results.multiFaceLandmarks[0];
            
            // Calculate ML-based metrics from landmarks
            // 1. Eye Contact (based on iris position and head pose)
            // Landmark indices for eyes and iris (standard MediaPipe mesh)
            const leftIris = landmarks[468]; 
            const rightIris = landmarks[473];
            const noseTip = landmarks[1];
            
            // Simple gaze heuristic: distance of iris from nose center (normalized)
            const horizontalGaze = Math.abs((leftIris.x + rightIris.x) / 2 - noseTip.x);
            const verticalGaze = Math.abs((leftIris.y + rightIris.y) / 2 - noseTip.y);
            
            // Eye contact is higher when gaze is closer to nose center (pointing at camera)
            const currentEyeContact = Math.max(0, 1 - (horizontalGaze * 5 + verticalGaze * 8));
            metricsRef.current.eyeContactScore = metricsRef.current.eyeContactScore * 0.8 + currentEyeContact * 0.2;

            // 2. Head Jitter (Fumbling/Nervousness)
            if (metricsRef.current.lastLandmarks) {
              const dx = landmarks[1].x - metricsRef.current.lastLandmarks[1].x;
              const dy = landmarks[1].y - metricsRef.current.lastLandmarks[1].y;
              const jitter = Math.sqrt(dx*dx + dy*dy) * 100;
              metricsRef.current.headJitter = metricsRef.current.headJitter * 0.7 + jitter * 0.3;
            }
            metricsRef.current.lastLandmarks = landmarks;

            // 3. Focus (Head Orientation centered)
            const faceWidth = Math.abs(landmarks[234].x - landmarks[454].x);
            const faceCenter = (landmarks[234].x + landmarks[454].x) / 2;
            const screenCenterOff = Math.abs(faceCenter - 0.5);
            const currentFocus = Math.max(0, 1 - (screenCenterOff * 3 + Math.abs(landmarks[10].x - landmarks[152].x) * 2));
            metricsRef.current.focusScore = metricsRef.current.focusScore * 0.9 + currentFocus * 0.1;
          } else {
            setIsUserDetected(false);
            metricsRef.current.eyeContactScore *= 0.9;
            metricsRef.current.focusScore *= 0.9;
          }
        });

        faceMeshRef.current = fm;
        engineActiveRef.current = true;
        setMlStatus('active');
      } catch (err) {
        console.error("ML Init Error:", err);
        setMlStatus('error');
      }
    };

    const stopCamera = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => {
          track.stop();
          track.enabled = false;
        });
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(console.error);
        audioContextRef.current = null;
      }
      if (isMounted) {
        setStream(null);
        setIsUserDetected(false);
      }
    };

    const startCamera = async () => {
      try {
        let videoStream: MediaStream | null = null;
        let audioStream: MediaStream | null = null;

        try {
          videoStream = await navigator.mediaDevices.getUserMedia({ 
            video: { width: 640, height: 480, facingMode: "user" } 
          });
        } catch (vErr) {
          console.error("Video access failed:", vErr);
        }

        try {
          audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch (aErr) {
          console.error("Audio access failed:", aErr);
        }

        if (!isMounted || !isActive) {
          videoStream?.getTracks().forEach(t => t.stop());
          audioStream?.getTracks().forEach(t => t.stop());
          return;
        }

        const tracks = [...(videoStream?.getTracks() || []), ...(audioStream?.getTracks() || [])];
        if (tracks.length === 0) throw new Error("No media tracks available");
        
        const mediaStream = new MediaStream(tracks);
        streamRef.current = mediaStream;
        setStream(mediaStream);
        
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
        }

        if (audioStream) {
          const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
          const source = audioContext.createMediaStreamSource(audioStream);
          const analyser = audioContext.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          audioContextRef.current = audioContext;
          analyserRef.current = analyser;
        }

        await initML();
      } catch (err) {
        console.error("Error accessing camera/audio:", err);
      }
    };

    if (isActive) {
      startCamera();
    } else {
      stopCamera();
    }

    return () => {
      isMounted = false;
      engineActiveRef.current = false;
      stopCamera();
      if (faceMeshRef.current) {
        const fm = faceMeshRef.current;
        faceMeshRef.current = null;
        fm.close().catch(console.error);
      }
    };
  }, [isActive]);

  // Main real-time signal loop
  useEffect(() => {
    if (!isActive || !videoRef.current) return;

    let animationFrame: number;
    let lastMlRun = 0;

    const runLoop = async () => {
      const now = Date.now();

      // 1. ML Vision Analysis (throttled to 15fps for performance)
      if (engineActiveRef.current && faceMeshRef.current && videoRef.current && videoRef.current.readyState === 4 && now - lastMlRun > 66) {
        try {
          await faceMeshRef.current.send({ image: videoRef.current });
          lastMlRun = now;
        } catch (e) {
          if (engineActiveRef.current) {
            console.warn("ML Frame Drop", e);
          }
        }
      }

      // 2. Audio Signal Analysis
      if (analyserRef.current) {
        const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(dataArray);
        const energy = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
        metricsRef.current.energyHistory.push(energy);
        if (metricsRef.current.energyHistory.length > 50) metricsRef.current.energyHistory.shift();

        const silenceThreshold = 5;
        if (energy < silenceThreshold) {
          if (metricsRef.current.silenceStart === null) {
            metricsRef.current.silenceStart = now;
          } else if (now - metricsRef.current.silenceStart > 1000) {
            metricsRef.current.pauseCount++;
            metricsRef.current.silenceStart = now;
          }
        } else {
          metricsRef.current.silenceStart = null;
        }
      }

      // 3. Dispatch Hybrid ML-Based Signals
      if (now - metricsRef.current.lastUpdate > 200) {
        if (onMetricsUpdate) {
          const avgEnergy = metricsRef.current.energyHistory.reduce((a, b) => a + b, 0) / Math.max(1, metricsRef.current.energyHistory.length);
          const vocalConfidence = Math.min(1, avgEnergy / 20);
          
          // Fumbling is high jitter or high vocal energy spikes
          const fumblingScore = Math.min(1, metricsRef.current.headJitter / 5);

          onMetricsUpdate({
            confidence: isUserDetected ? Math.min(1, (vocalConfidence * 0.4 + metricsRef.current.focusScore * 0.6) * 1.1) : 0,
            pauses: metricsRef.current.pauseCount,
            fumbling: isUserDetected ? fumblingScore : 0,
            isUserDetected,
            focus: metricsRef.current.focusScore,
            eyeContact: metricsRef.current.eyeContactScore
          });

          metricsRef.current.pauseCount = 0;
          metricsRef.current.lastUpdate = now;
        }
      }

      animationFrame = requestAnimationFrame(runLoop);
    };

    runLoop();
    return () => cancelAnimationFrame(animationFrame);
  }, [isActive, onMetricsUpdate, isUserDetected]);

  return (
    <div className="relative w-full aspect-video bg-slate-900 rounded-xl overflow-hidden border border-slate-800 shadow-2xl">
      {isActive ? (
        <>
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="w-full h-full object-cover scale-x-[-1]"
          />
          {mlStatus === 'loading' && (
            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center">
              <div className="flex flex-col items-center gap-3">
                <BrainCircuit className="w-8 h-8 text-indigo-400 animate-pulse" />
                <p className="text-[10px] font-bold text-white uppercase tracking-widest">Warming Up ML Bio-Engine...</p>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-col items-center justify-center h-full text-slate-500">
          <CameraOff size={48} className="mb-4 opacity-20" />
          <p className="text-sm font-medium">Camera is off</p>
        </div>
      )}
      <div className="absolute top-4 right-4 flex items-center gap-2 px-3 py-1.5 bg-black/50 backdrop-blur-md rounded-full border border-white/10">
        <div className={cn("w-2 h-2 rounded-full", mlStatus === 'active' ? "bg-emerald-500 animate-pulse" : "bg-slate-500")} />
        <span className="text-[10px] font-bold uppercase tracking-wider text-white">
          {mlStatus === 'active' ? "ML BIO-METRICS ACTIVE" : mlStatus === 'loading' ? "HYDRA CALIBRATING" : "STANDBY"}
        </span>
      </div>
    </div>
  );
};
