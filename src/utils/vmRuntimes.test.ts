import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VM_RUNTIMES,
  formatBinarySize,
  getVmRuntimeById,
  inspectPeHeader,
  resolveVmIframeSrc,
} from './vmRuntimes';

function makePeHeader(machine: number): Uint8Array {
  const buf = new Uint8Array(128);
  buf[0] = 0x4d; // 'M'
  buf[1] = 0x5a; // 'Z'
  const peOffset = 0x40;
  buf[0x3c] = peOffset;
  buf[peOffset] = 0x50; // 'P'
  buf[peOffset + 1] = 0x45; // 'E'
  buf[peOffset + 4] = machine & 0xff;
  buf[peOffset + 5] = (machine >> 8) & 0xff;
  return buf;
}

test('VM runtimes expose real Windows x86 VMs and BoxedWine EXE runner', () => {
  assert.ok(VM_RUNTIMES.length >= 6);
  const win2k = getVmRuntimeById('win2000');
  assert.equal(win2k.targetUrl, 'https://copy.sh/v86/?profile=windows2000');
  assert.equal(resolveVmIframeSrc(win2k), 'https://copy.sh/v86/?profile=windows2000');

  const exeRunner = getVmRuntimeById('exe-runner');
  assert.equal(exeRunner.useGateway, true);
  assert.equal(resolveVmIframeSrc(exeRunner), '/gw/https/exebrowser.com/load-exe/');
});

test('inspectPeHeader distinguishes Win32 x86, Win64 x86_64, and non-PE binaries', () => {
  const win32 = inspectPeHeader(makePeHeader(0x014c), 'pinball.exe', 2_400_000);
  assert.equal(win32.isPeBinary, true);
  assert.equal(win32.arch, 'win32-x86');
  assert.equal(win32.recommendedRuntime, 'exe-runner');

  const win64 = inspectPeHeader(makePeHeader(0x8664), 'RobloxPlayerBeta.exe', 48_000_000);
  assert.equal(win64.isPeBinary, true);
  assert.equal(win64.arch, 'win64-x64');
  assert.equal(win64.recommendedRuntime, 'cloud-gpu');

  const randomBytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
  const nonPe = inspectPeHeader(randomBytes, 'archive.zip', 12_000);
  assert.equal(nonPe.isPeBinary, false);
  assert.equal(nonPe.arch, 'non-pe');
});

test('formatBinarySize formats bytes into KB and MB cleanly', () => {
  assert.equal(formatBinarySize(512), '1 KB');
  assert.equal(formatBinarySize(2 * 1024 * 1024), '2.00 MB');
});
