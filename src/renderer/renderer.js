const { ipcRenderer } = require('electron');

const consoleEl = document.getElementById('console');
const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');
const deviceId = document.getElementById('deviceId');

// Dialog elements
const dialogModal = document.getElementById('dialogModal');
const dialogTitle = document.getElementById('dialogTitle');
const dialogMessage = document.getElementById('dialogMessage');
const dialogInput = document.getElementById('dialogInput');
const dialogConfirm = document.getElementById('dialogConfirm');
const dialogCancel = document.getElementById('dialogCancel');

let stressActive = false;
let dialogResolve = null;

// ============= CUSTOM DIALOG FUNCTION =============
function showDialog(title, message, defaultValue = '30') {
  return new Promise((resolve) => {
    dialogTitle.textContent = title;
    dialogMessage.textContent = message;
    dialogInput.value = defaultValue;
    dialogModal.classList.add('active');
    dialogInput.focus();
    dialogInput.select();
    
    dialogResolve = resolve;
  });
}

// Dialog event handlers
dialogConfirm.onclick = () => {
  if (dialogResolve) {
    const value = parseInt(dialogInput.value);
    dialogResolve(isNaN(value) ? 30 : value);
    dialogModal.classList.remove('active');
    dialogResolve = null;
  }
};

dialogCancel.onclick = () => {
  if (dialogResolve) {
    dialogResolve(null);
    dialogModal.classList.remove('active');
    dialogResolve = null;
  }
};

// Close dialog on Enter key
dialogInput.onkeydown = (e) => {
  if (e.key === 'Enter') {
    dialogConfirm.click();
  }
  if (e.key === 'Escape') {
    dialogCancel.click();
  }
};

// Close dialog when clicking outside
dialogModal.onclick = (e) => {
  if (e.target === dialogModal) {
    dialogCancel.click();
  }
};

// ============= LOGGING FUNCTION =============
function log(msg, type = 'info') {
  const div = document.createElement('div');
  const time = new Date().toLocaleTimeString();
  div.textContent = `[${time}] ${msg}`;
  div.className = type;
  consoleEl.appendChild(div);
  consoleEl.scrollTop = consoleEl.scrollHeight;
}

// ============= STRESS TEST UPDATES =============
ipcRenderer.on('stress-update', (event, data) => {
  if (data.type === 'start') {
    stressActive = true;
    document.getElementById('stopStressBtn').disabled = false;
    log(data.message, 'header');
    log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'header');
  } else if (data.type === 'info') {
    log(data.message, 'info');
  } else if (data.type === 'success') {
    log(data.message, 'success');
  } else if (data.type === 'warning') {
    log(data.message, 'warning');
  } else if (data.type === 'error') {
    log(data.message, 'error');
  } else if (data.type === 'progress') {
    // Calculate progress percentage
    const progress = data.elapsed ? Math.min(100, Math.round((data.elapsed / 30) * 100)) : 0;
    const barLength = 30;
    const filled = Math.round((progress / 100) * barLength);
    const bar = '█'.repeat(Math.min(filled, barLength)) + '░'.repeat(Math.max(0, barLength - filled));
    
    let statusLine = `[${data.elapsed || 0}s] ${bar} ${progress}% | ${data.message}`;
    
    // Determine log type based on data
    let type = 'info';
    if (data.cpuUsage && parseFloat(data.cpuUsage) > 80) {
      type = 'success';
    } else if (data.cpuUsage && parseFloat(data.cpuUsage) > 50) {
      type = 'info';
    } else if (data.cpuUsage && parseFloat(data.cpuUsage) < 30 && data.iteration > 5) {
      type = 'warning';
    }
    
    log(statusLine, type);
    
    // Show stats every 5 iterations
    if (data.iteration % 5 === 0) {
      let stats = `📊 Stats: Iter ${data.iteration}`;
      if (data.cpuUsage) stats += ` | CPU ${data.cpuUsage}%`;
      if (data.temperature) stats += ` | Temp ${data.temperature}°C`;
      if (data.usedMB) stats += ` | RAM ${data.usedMB}MB`;
      if (data.totalMem) stats += `/${data.totalMem}MB`;
      if (data.usedPercent) stats += ` (${data.usedPercent}%)`;
      if (data.loopTime) stats += ` | ${data.loopTime}ms`;
      log(stats, 'info');
    }
  } else if (data.type === 'complete') {
    stressActive = false;
    document.getElementById('stopStressBtn').disabled = true;
    log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'header');
    log(`✅ ${data.message}`, 'success');
    log(`📊 Test: ${data.test} Stress`, 'info');
    log(`📊 Duration: ${data.duration}s`, 'info');
    log(`📊 Total iterations: ${data.totalIterations}`, 'info');
    
    if (data.peakCPU !== undefined) {
      log(`📊 Peak CPU: ${data.peakCPU}%`, data.peakCPU > 70 ? 'success' : 'warning');
    }
    if (data.peakTemp !== undefined) {
      log(`📊 Peak Temperature: ${data.peakTemp}°C`, data.peakTemp > 60 ? 'warning' : 'info');
    }
    if (data.peakMemory !== undefined) {
      log(`📊 Peak Memory: ${data.peakMemory}MB`, 'info');
    }
    if (data.totalMemory !== undefined) {
      log(`📊 Total Memory: ${data.totalMemory}MB`, 'info');
    }
    if (data.errors !== undefined && data.errors > 0) {
      log(`📊 Errors encountered: ${data.errors}`, 'warning');
    }
    
    // Show health status
    if (data.healthStatus) {
      log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'header');
      log(`🏥 ${data.healthStatus}`, data.healthType || 'info');
      
      // Additional health tips
      if (data.healthType === 'warning') {
        log('💡 Tip: Consider checking for thermal throttling or hardware issues', 'info');
      } else if (data.healthType === 'success') {
        log('✅ Device passed stress test! All systems operational.', 'success');
      }
    }
    log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'header');
  } else if (data.type === 'error') {
    stressActive = false;
    document.getElementById('stopStressBtn').disabled = true;
    log(data.message, 'error');
  }
});

// ============= INITIAL LOG =============
log('=== Phone Testing Tool v2.0 ===', 'header');
log('ADB: C:\\Users\\ChipTech\\Downloads\\platform-tools-latest-windows (1)\\platform-tools\\adb.exe', 'info');
log('----------------------------------------', 'header');
log('💡 Tip: Use stress tests to check if your CPU is working properly', 'info');
log('📊 CPU should reach 80-100% usage during stress test', 'info');
log('🌡️ Temperatures above 70°C indicate overheating', 'warning');
log('----------------------------------------', 'header');

// ============= EVENT HANDLERS =============

// Connect
document.getElementById('connectBtn').onclick = async () => {
  log('🔍 Checking for devices...', 'info');
  try {
    const result = await ipcRenderer.invoke('check-adb');
    if (result.error) {
      log(`❌ Error: ${result.error}`, 'error');
      return;
    }
    if (result.hasDevice) {
      statusDot.className = 'dot on';
      statusText.textContent = '✅ Connected';
      deviceId.textContent = `📱 ${result.devices[0].id}`;
      log('✅ Device connected successfully!', 'success');
      
      const info = await ipcRenderer.invoke('get-device-info');
      if (!info.error) {
        log(`📱 Model: ${info.model}`, 'info');
        log(`🏷️ Brand: ${info.brand}`, 'info');
        log(`🏭 Manufacturer: ${info.manufacturer}`, 'info');
        log(`🤖 Android: ${info.android} (SDK ${info.sdk})`, 'info');
        log(`📝 Build: ${info.build}`, 'info');
        if (info.battery !== 'N/A') {
          log(`🔋 Battery: ${info.battery}%`, parseInt(info.battery) < 20 ? 'warning' : 'info');
        }
      }
    } else {
      statusDot.className = 'dot off';
      statusText.textContent = '❌ No device';
      deviceId.textContent = 'Please connect and enable USB debugging';
      log('⚠️ No device detected.', 'warning');
    }
  } catch (e) {
    log(`❌ Error: ${e.message}`, 'error');
  }
};

// CPU Test
document.getElementById('cpuBtn').onclick = async () => {
  log('=== CPU Test ===', 'header');
  try {
    const info = await ipcRenderer.invoke('get-cpu-info');
    if (info.error) {
      log(`Error: ${info.error}`, 'error');
      return;
    }
    log(`🔍 CPU: ${info.brand}`, 'info');
    log(`🔢 Cores: ${info.cores}`, 'info');
    
    const usage = await ipcRenderer.invoke('get-cpu-usage');
    if (!usage.error) {
      log(`📊 Current CPU Usage: ${usage.usage}%`, parseFloat(usage.usage) > 50 ? 'warning' : 'info');
    }
    log('✅ CPU test complete', 'success');
  } catch(e) { log(`❌ Error: ${e.message}`, 'error'); }
  log('=== End CPU Test ===', 'header');
};

// RAM Test
document.getElementById('ramBtn').onclick = async () => {
  log('=== RAM Test ===', 'header');
  try {
    const info = await ipcRenderer.invoke('get-ram-usage');
    if (info.error) {
      log(`Error: ${info.error}`, 'error');
      return;
    }
    log(`💾 Total RAM: ${info.totalMB} MB`, 'info');
    log(`💾 Used RAM: ${info.usedMB} MB (${info.usedPercent}%)`, info.usedPercent > 80 ? 'warning' : 'info');
    log(`💾 Free RAM: ${info.freeMB} MB`, 'info');
    log('✅ RAM test complete', 'success');
  } catch(e) { log(`❌ Error: ${e.message}`, 'error'); }
  log('=== End RAM Test ===', 'header');
};

// Battery Test
document.getElementById('batteryBtn').onclick = async () => {
  log('=== Battery Test ===', 'header');
  try {
    const battery = await ipcRenderer.invoke('get-battery');
    if (battery.error) {
      log(`Error: ${battery.error}`, 'error');
      return;
    }
    log(`🔋 Level: ${battery.level}%`, parseInt(battery.level) < 20 ? 'warning' : 'info');
    log(`⚡ Status: ${battery.status}`, 'info');
    log(`💚 Health: ${battery.health}`, 'info');
    log(`🌡️ Temperature: ${battery.temperature}°C`, parseFloat(battery.temperature) > 45 ? 'warning' : 'info');
    log(`⚡ Voltage: ${battery.voltage}V`, 'info');
    if (parseInt(battery.level) < 20) {
      log('⚠️ Battery is low! Please charge your device.', 'warning');
    }
    log('✅ Battery test complete', 'success');
  } catch(e) { log(`❌ Error: ${e.message}`, 'error'); }
  log('=== End Battery Test ===', 'header');
};

// Performance Test
document.getElementById('perfBtn').onclick = async () => {
  log('=== Performance Test ===', 'header');
  try {
    const result = await ipcRenderer.invoke('run-performance');
    if (result.success) {
      result.results.forEach(line => log(`📊 ${line}`, 'info'));
      log('✅ Performance test complete', 'success');
    } else {
      log(`Error: ${result.error}`, 'error');
    }
  } catch(e) { log(`❌ Error: ${e.message}`, 'error'); }
  log('=== End Performance Test ===', 'header');
};

// ============= STRESS TESTS =============

// CPU Stress Test
document.getElementById('cpuStressBtn').onclick = async () => {
  if (stressActive) {
    log('⚠️ Stress test already running!', 'warning');
    return;
  }
  
  const seconds = await showDialog('🔥 CPU Stress Test', 'Enter test duration in seconds:\n(CPU should reach 80-100% usage)', '30');
  if (seconds === null) {
    log('❌ Test cancelled', 'info');
    return;
  }
  
  log('🔥 Starting REAL CPU Stress Test...', 'header');
  log('📊 This test pushes CPU to 100% to check for stability issues', 'info');
  log('✅ A healthy CPU should reach 80-100% usage', 'info');
  log('⚠️ Low CPU usage may indicate throttling or hardware issues', 'warning');
  
  const result = await ipcRenderer.invoke('start-cpu-stress', seconds);
  if (!result.success) {
    log(`❌ Stress test failed: ${result.error}`, 'error');
  }
};

// Memory Stress Test
document.getElementById('memStressBtn').onclick = async () => {
  if (stressActive) {
    log('⚠️ Stress test already running!', 'warning');
    return;
  }
  
  const seconds = await showDialog('💾 Memory Stress Test', 'Enter test duration in seconds:', '20');
  if (seconds === null) {
    log('❌ Test cancelled', 'info');
    return;
  }
  
  log('💾 Starting Memory Stress Test...', 'header');
  log('📊 Testing memory allocation and stability', 'info');
  
  const result = await ipcRenderer.invoke('start-memory-stress', seconds);
  if (!result.success) {
    log(`❌ Stress test failed: ${result.error}`, 'error');
  }
};

// Combined Stress Test
document.getElementById('combinedStressBtn').onclick = async () => {
  if (stressActive) {
    log('⚠️ Stress test already running!', 'warning');
    return;
  }
  
  const seconds = await showDialog('💥 Combined Stress Test', 'Enter test duration in seconds:\n(Tests both CPU and Memory simultaneously)', '30');
  if (seconds === null) {
    log('❌ Test cancelled', 'info');
    return;
  }
  
  log('💥 Starting COMBINED Stress Test...', 'header');
  log('📊 Testing both CPU and Memory simultaneously - Maximum stress!', 'info');
  log('✅ A healthy device should maintain high CPU usage under combined load', 'info');
  
  const result = await ipcRenderer.invoke('start-combined-stress', seconds);
  if (!result.success) {
    log(`❌ Stress test failed: ${result.error}`, 'error');
  }
};

// Stop Stress Test
document.getElementById('stopStressBtn').onclick = async () => {
  if (!stressActive) {
    log('ℹ️ No stress test running', 'info');
    return;
  }
  log('⏹️ Stopping stress test...', 'warning');
  await ipcRenderer.invoke('stop-stress');
  stressActive = false;
  document.getElementById('stopStressBtn').disabled = true;
  log('✅ Stress test stopped by user', 'success');
};

// ============= OTHER FEATURES =============

// Screenshot
document.getElementById('screenshotBtn').onclick = async () => {
  log('=== Screenshot ===', 'header');
  try {
    const result = await ipcRenderer.invoke('take-screenshot');
    if (result.success) {
      log(`📸 Screenshot saved to: ${result.path}`, 'success');
    } else {
      log(`❌ Error: ${result.error}`, 'error');
    }
  } catch(e) { log(`❌ Error: ${e.message}`, 'error'); }
  log('=== End Screenshot ===', 'header');
};

// Logcat
document.getElementById('logcatBtn').onclick = async () => {
  log('=== Logcat (Last 50 lines) ===', 'header');
  try {
    const result = await ipcRenderer.invoke('get-logcat');
    if (result.success) {
      const lines = result.logs.split('\n');
      let count = 0;
      lines.forEach(line => {
        if (line.trim()) {
          count++;
          if (line.includes(' E ')) {
            log(line, 'error');
          } else if (line.includes(' W ')) {
            log(line, 'warning');
          } else if (line.includes(' I ')) {
            log(line, 'info');
          } else {
            log(line, 'info');
          }
        }
      });
      log(`✅ Logcat loaded (${count} lines)`, 'success');
    } else {
      log(`Error: ${result.error}`, 'error');
    }
  } catch(e) { log(`❌ Error: ${e.message}`, 'error'); }
  log('=== End Logcat ===', 'header');
};

// Restart
document.getElementById('restartBtn').onclick = async () => {
  if (!confirm('⚠️ Are you sure you want to restart the phone?')) return;
  log('🔄 Restarting phone...', 'warning');
  const result = await ipcRenderer.invoke('restart-phone');
  if (result.success) {
    log('✅ Phone is restarting!', 'success');
    statusDot.className = 'dot off';
    statusText.textContent = 'Restarting...';
  } else {
    log(`❌ Restart failed: ${result.error}`, 'error');
  }
};

// Recovery
document.getElementById('recoveryBtn').onclick = async () => {
  if (!confirm('⚠️ Reboot to Recovery Mode?')) return;
  log('🔧 Rebooting to recovery...', 'warning');
  const result = await ipcRenderer.invoke('reboot-recovery');
  if (result.success) {
    log('✅ Rebooting to recovery!', 'success');
  } else {
    log(`❌ Recovery failed: ${result.error}`, 'error');
  }
};

// Bootloader
document.getElementById('bootloaderBtn').onclick = async () => {
  if (!confirm('⚠️ Reboot to Bootloader Mode?')) return;
  log('⚙️ Rebooting to bootloader...', 'warning');
  const result = await ipcRenderer.invoke('reboot-bootloader');
  if (result.success) {
    log('✅ Rebooting to bootloader!', 'success');
  } else {
    log(`❌ Bootloader failed: ${result.error}`, 'error');
  }
};

// Clear Console
document.getElementById('clearBtn').onclick = () => {
  consoleEl.innerHTML = '';
  log('🧹 Console cleared', 'info');
  log('=== Phone Testing Tool v2.0 ===', 'header');
  log('💡 Tip: Use stress tests to check if your CPU is working properly', 'info');
  log('📊 CPU should reach 80-100% usage during stress test', 'info');
  log('🌡️ Temperatures above 70°C indicate overheating', 'warning');
};

// ============= AUTO-CONNECT ON START =============
setTimeout(() => {
  document.getElementById('connectBtn').click();
}, 1500);

// ============= KEYBOARD SHORTCUTS =============
document.addEventListener('keydown', (e) => {
  
  // Ctrl+R to restart (if in focus)
  if (e.ctrlKey && e.key === 'r') {
    e.preventDefault();
    document.getElementById('restartBtn').click();
  }
});

log('💡 Keyboard shortcuts: Ctrl+C = Clear Console', 'info');
log('💡 Ctrl+R = Restart Device (when connected)', 'info');