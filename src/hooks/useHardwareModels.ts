import {useCallback, useEffect, useMemo, useState} from 'react';
import {fetchHardwareAndModels} from '../services/studioApi';
import {HardwareSpecs, RegistryModel} from '../types/studio';

/**
 * Tier 1 reference profile used cleanly when the local Python backend is not
 * yet running (for example, inside a cloud preview or before setup.sh/setup.bat).
 */
const OFFLINE_FALLBACK_HARDWARE: HardwareSpecs = {
  cpu_model: 'Reference Tier 1 Profile (local backend offline)',
  physical_cores: 6,
  logical_threads: 12,
  ram_total_gb: 32,
  ram_available_gb: 24,
  gpu_name: '8 GB VRAM Reference GPU',
  cuda_version: null,
  vram_total_gb: 8,
  disk_free_gb: 120,
  tier: 1,
};

const OFFLINE_FALLBACK_MODELS: RegistryModel[] = [
  {
    id: 'wan-2.1-t2v-1.3b',
    name: 'Wan 2.1 T2V-1.3B',
    type: 'video',
    min_vram_gb: 6,
    min_ram_gb: 16,
    disk_size_gb: 5.8,
    compatible: true,
    recommended: true,
    disabled_reason: null,
    installed: false,
    download_progress: 0,
    notes: 'Low-VRAM entry-point text-to-video model (480p).',
  },
  {
    id: 'wan-2.2-ti2v-5b-offload',
    name: 'Wan 2.2 TI2V-5B (Offload/FP8)',
    type: 'video',
    min_vram_gb: 8,
    min_ram_gb: 24,
    disk_size_gb: 11.4,
    compatible: true,
    recommended: true,
    disabled_reason: null,
    installed: false,
    download_progress: 0,
    notes: 'Unified Text/Image-to-Video with sequential CPU offloading & FP8 weights.',
  },
  {
    id: 'minimax-h3-gguf-lowvram',
    name: 'MiniMax H3 (GGUF Low-VRAM 480p)',
    type: 'video',
    min_vram_gb: 8,
    min_ram_gb: 28,
    disk_size_gb: 14.2,
    compatible: true,
    recommended: true,
    disabled_reason: null,
    installed: false,
    download_progress: 0,
    notes: 'Pruned 20B GGUF quantized build with omni-reference and stereo audio.',
  },
  {
    id: 'wan-2.2-ti2v-5b-full',
    name: 'Wan 2.2 TI2V-5B (Full)',
    type: 'video',
    min_vram_gb: 16,
    min_ram_gb: 32,
    disk_size_gb: 19.6,
    compatible: false,
    recommended: false,
    disabled_reason: 'Requires 16 GB VRAM (detected 8 GB, short by 8 GB).',
    installed: false,
    download_progress: 0,
    notes: 'Full BF16 unified Text/Image-to-Video without offloading.',
  },
  {
    id: 'hunyuan-video-1.5-8.3b',
    name: 'HunyuanVideo 1.5 (8.3B)',
    type: 'video',
    min_vram_gb: 16,
    min_ram_gb: 32,
    disk_size_gb: 24.5,
    compatible: false,
    recommended: false,
    disabled_reason: 'Requires 16 GB VRAM (detected 8 GB, short by 8 GB).',
    installed: false,
    download_progress: 0,
    notes: 'High-detail 720p/1080p video synthesis with offloading support.',
  },
  {
    id: 'minimax-h3-int8',
    name: 'MiniMax H3 (INT8)',
    type: 'video',
    min_vram_gb: 18,
    min_ram_gb: 48,
    disk_size_gb: 26.8,
    compatible: false,
    recommended: false,
    disabled_reason: 'Requires 18 GB VRAM and 48 GB RAM (detected 8 GB VRAM / 32 GB RAM).',
    installed: false,
    download_progress: 0,
    notes: 'INT8 quantized 20B pruned model with omni-reference & stereo audio.',
  },
  {
    id: 'ltx-2.5-22b',
    name: 'LTX-2.5 (22B)',
    type: 'video',
    min_vram_gb: 32,
    min_ram_gb: 64,
    disk_size_gb: 44.0,
    compatible: false,
    recommended: false,
    disabled_reason: 'Requires 32 GB VRAM and 64 GB RAM (detected 8 GB VRAM / 32 GB RAM).',
    installed: false,
    download_progress: 0,
    notes: 'Multi-shot cinematic generation with synchronized native audio.',
  },
  {
    id: 'wan-2.2-a14b-full',
    name: 'Wan 2.2 A14B (27B MoE)',
    type: 'video',
    min_vram_gb: 32,
    min_ram_gb: 64,
    disk_size_gb: 54.0,
    compatible: false,
    recommended: false,
    disabled_reason: 'Requires 32 GB VRAM and 64 GB RAM (detected 8 GB VRAM / 32 GB RAM).',
    installed: false,
    download_progress: 0,
    notes: 'High-end cinematic 27B Mixture-of-Experts video synthesis.',
  },
  {
    id: 'minimax-h3-full-bf16',
    name: 'MiniMax H3 (Full BF16)',
    type: 'video',
    min_vram_gb: 48,
    min_ram_gb: 96,
    disk_size_gb: 68.0,
    compatible: false,
    recommended: false,
    disabled_reason: 'Requires 48 GB VRAM and 96 GB RAM (detected 8 GB VRAM / 32 GB RAM).',
    installed: false,
    download_progress: 0,
    notes: 'Full 33B BF16 omni-reference video & stereo audio pipeline.',
  },
  {
    id: 'flux-1-schnell-gguf',
    name: 'Flux.1 Schnell (GGUF Q4)',
    type: 'image',
    min_vram_gb: 6,
    min_ram_gb: 16,
    disk_size_gb: 6.8,
    compatible: true,
    recommended: true,
    disabled_reason: null,
    installed: false,
    download_progress: 0,
    notes: 'Fast 4-step quantized Flux image & character-sheet generator.',
  },
  {
    id: 'sdxl-lightning-fp16',
    name: 'SDXL Lightning (FP16)',
    type: 'image',
    min_vram_gb: 6,
    min_ram_gb: 16,
    disk_size_gb: 6.5,
    compatible: true,
    recommended: true,
    disabled_reason: null,
    installed: false,
    download_progress: 0,
    notes: 'Lightweight quantized SDXL model for rapid stills & character sheets.',
  },
  {
    id: 'flux-1-dev-fp8',
    name: 'Flux.1 Dev (FP8)',
    type: 'image',
    min_vram_gb: 12,
    min_ram_gb: 32,
    disk_size_gb: 12.1,
    compatible: false,
    recommended: false,
    disabled_reason: 'Requires 12 GB VRAM (detected 8 GB, short by 4 GB).',
    installed: false,
    download_progress: 0,
    notes: 'High-fidelity FP8 editorial & reference-conditioned image generation.',
  },
];

export function useHardwareModels() {
  const [hardware, setHardware] = useState<HardwareSpecs>(OFFLINE_FALLBACK_HARDWARE);
  const [models, setModels] = useState<RegistryModel[]>(OFFLINE_FALLBACK_MODELS);
  const [isBackendOnline, setIsBackendOnline] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const data = await fetchHardwareAndModels(2500);
      if (data?.hardware && Array.isArray(data?.models) && data.models.length > 0) {
        setHardware(data.hardware);
        setModels(data.models);
        setIsBackendOnline(true);
      }
    } catch {
      setIsBackendOnline(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const videoModels = useMemo(
    () => models.filter((m) => m.type === 'video'),
    [models],
  );

  const imageModels = useMemo(
    () => models.filter((m) => m.type === 'image'),
    [models],
  );

  return {
    hardware,
    models,
    videoModels,
    imageModels,
    isBackendOnline,
    refresh,
  };
}
