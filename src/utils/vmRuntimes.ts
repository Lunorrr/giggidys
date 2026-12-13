import { encodeGatewayPath } from './gatewayRewriter';

export type VmRuntimeId =
  | 'win2000'
  | 'exe-runner'
  | 'exe-library'
  | 'win98'
  | 'reactos'
  | 'custom-iso'
  | 'webvm';

export interface VmRuntimeProfile {
  id: VmRuntimeId;
  label: string;
  shortLabel: string;
  engineLabel: string;
  description: string;
  targetUrl: string;
  useGateway: boolean;
  supportsExeDrop: boolean;
  supportsIsoBoot: boolean;
}

export interface CloudGpuTarget {
  id: string;
  label: string;
  detail: string;
  url: string;
}

export interface PeInspectionResult {
  fileName: string;
  sizeLabel: string;
  isPeBinary: boolean;
  arch: 'win32-x86' | 'win64-x64' | 'arm64' | 'dos-mz' | 'non-pe';
  archLabel: string;
  compatibilityNote: string;
  recommendedRuntime: VmRuntimeId | 'cloud-gpu';
}

export const VM_RUNTIMES: VmRuntimeProfile[] = [
  {
    id: 'win2000',
    label: 'Windows 2000 Pro',
    shortLabel: 'Windows 2000 VM',
    engineLabel: 'v86 x86 Hardware',
    description:
      'Boots a real Pentium x86 Windows 2000 VM directly in WebAssembly with Blender, GIMP 2, VLC, Notepad++, WinZip, Dev-C++, Internet Explorer, and custom disk mounts.',
    targetUrl: 'https://copy.sh/v86/?profile=windows2000',
    useGateway: false,
    supportsExeDrop: false,
    supportsIsoBoot: true,
  },
  {
    id: 'exe-runner',
    label: 'Win32 .EXE Runner',
    shortLabel: 'Run .EXE (Wine)',
    engineLabel: 'BoxedWine + Wine 1.7.55 WASM',
    description:
      'Select any local Win32 .exe, installer, or .zip folder from your device and execute it directly inside WebAssembly Wine.',
    targetUrl: 'https://exebrowser.com/load-exe/',
    useGateway: true,
    supportsExeDrop: true,
    supportsIsoBoot: false,
  },
  {
    id: 'exe-library',
    label: '.EXE Software Vault',
    shortLabel: '167 .EXE Apps',
    engineLabel: 'BoxedWine / DOSBox WASM',
    description:
      'Launch 167 playable Windows .exe and classic PC programs in one click — Space Cadet Pinball, DOOM, SkiFree, 7-Zip, and portable Win32 utilities.',
    targetUrl: 'https://exebrowser.com/',
    useGateway: true,
    supportsExeDrop: true,
    supportsIsoBoot: false,
  },
  {
    id: 'win98',
    label: 'Windows 98 SE',
    shortLabel: 'Windows 98 SE',
    engineLabel: 'v86 x86 Hardware',
    description:
      'Full x86 Windows 98 Second Edition environment with retro desktop, MS-DOS prompt, and local floppy or CD ISO mounting.',
    targetUrl: 'https://copy.sh/v86/?profile=windows98',
    useGateway: false,
    supportsExeDrop: false,
    supportsIsoBoot: true,
  },
  {
    id: 'reactos',
    label: 'ReactOS Win32',
    shortLabel: 'ReactOS NT',
    engineLabel: 'v86 x86 Hardware',
    description:
      'Open-source binary-compatible Windows NT operating system running live on emulated x86 CPU hardware.',
    targetUrl: 'https://copy.sh/v86/?profile=reactos',
    useGateway: false,
    supportsExeDrop: false,
    supportsIsoBoot: true,
  },
  {
    id: 'custom-iso',
    label: 'Custom ISO / IMG Booter',
    shortLabel: 'Custom ISO',
    engineLabel: 'v86 BIOS & Disk',
    description:
      'Mount your own Windows .iso, hard drive .img, or floppy image directly onto an x86 virtual machine with customizable RAM and VRAM.',
    targetUrl: 'https://copy.sh/v86/',
    useGateway: false,
    supportsExeDrop: false,
    supportsIsoBoot: true,
  },
  {
    id: 'webvm',
    label: 'WebVM Debian x86',
    shortLabel: 'WebVM x86',
    engineLabel: 'CheerpX x86 Sandbox',
    description:
      'Full Linux x86 virtual machine with bash shell, Python, GCC compilers, and container filesystem.',
    targetUrl: 'https://webvm.io/',
    useGateway: false,
    supportsExeDrop: false,
    supportsIsoBoot: false,
  },
];

export const CLOUD_GPU_TARGETS: CloudGpuTarget[] = [
  {
    id: 'roblox-easyfun',
    label: 'Roblox Cloud GPU',
    detail: 'Streams 64-bit Roblox without local .exe install',
    url: 'https://www.easyfun.gg/games/roblox.html',
  },
  {
    id: 'geforce-now',
    label: 'GeForce Now Free Tier',
    detail: 'Remote Windows DX12 GPU session',
    url: 'https://play.geforcenow.com',
  },
  {
    id: 'puter-desktop',
    label: 'Puter Cloud OS',
    detail: 'Browser cloud desktop & storage',
    url: 'https://puter.com/',
  },
];

export function getVmRuntimeById(id: VmRuntimeId): VmRuntimeProfile {
  return VM_RUNTIMES.find((r) => r.id === id) ?? VM_RUNTIMES[0];
}

export function resolveVmIframeSrc(profile: VmRuntimeProfile): string {
  if (!profile.useGateway) {
    return profile.targetUrl;
  }
  return encodeGatewayPath(profile.targetUrl) || profile.targetUrl;
}

export function formatBinarySize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function inspectPeHeader(
  bytes: Uint8Array,
  fileName: string,
  fileSizeBytes: number,
): PeInspectionResult {
  const sizeLabel = formatBinarySize(fileSizeBytes);
  const hasMz = bytes.length >= 2 && bytes[0] === 0x4d && bytes[1] === 0x5a;

  if (!hasMz) {
    return {
      fileName,
      sizeLabel,
      isPeBinary: false,
      arch: 'non-pe',
      archLabel: 'Non-Windows Binary',
      compatibilityNote:
        'Not a standard Windows MZ/PE file. Load .zip/.iso packages in Custom ISO or Wine runner.',
      recommendedRuntime: 'custom-iso',
    };
  }

  if (bytes.length >= 64) {
    const peOffset =
      bytes[0x3c] |
      (bytes[0x3d] << 8) |
      (bytes[0x3e] << 16) |
      (bytes[0x3f] << 24);

    if (
      peOffset > 0 &&
      peOffset + 6 <= bytes.length &&
      bytes[peOffset] === 0x50 &&
      bytes[peOffset + 1] === 0x45
    ) {
      const machine = bytes[peOffset + 4] | (bytes[peOffset + 5] << 8);
      if (machine === 0x014c) {
        return {
          fileName,
          sizeLabel,
          isPeBinary: true,
          arch: 'win32-x86',
          archLabel: 'Win32 (32-bit x86 PE)',
          compatibilityNote:
            'Compatible with the Win32 .EXE Runner (BoxedWine WASM) — select it inside the Wine loader below.',
          recommendedRuntime: 'exe-runner',
        };
      }
      if (machine === 0x8664) {
        return {
          fileName,
          sizeLabel,
          isPeBinary: true,
          arch: 'win64-x64',
          archLabel: 'Win64 (64-bit x86_64 PE)',
          compatibilityNote:
            '64-bit Windows binary detected. 32-bit WebAssembly Wine cannot run Win64/DX12 apps directly — launch Roblox or GeForce Now Cloud GPU instead.',
          recommendedRuntime: 'cloud-gpu',
        };
      }
      if (machine === 0xaa64) {
        return {
          fileName,
          sizeLabel,
          isPeBinary: true,
          arch: 'arm64',
          archLabel: 'Windows ARM64 PE',
          compatibilityNote:
            'Windows ARM64 executable requires native hardware or a Cloud GPU instance.',
          recommendedRuntime: 'cloud-gpu',
        };
      }
    }
  }

  return {
    fileName,
    sizeLabel,
    isPeBinary: true,
    arch: 'dos-mz',
    archLabel: '16-bit DOS / Legacy MZ',
    compatibilityNote:
      'Legacy DOS/Win16 executable — runnable inside BoxedWine / .EXE Software Vault or Windows 98 SE x86 VM.',
    recommendedRuntime: 'win98',
  };
}
