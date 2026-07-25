const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const { exec } = require('child_process');
const util = require('util');
const execPromise = util.promisify(exec);

let mainWindow;

// YOUR ADB PATH
const ADB_PATH = 'C:\\Users\\ChipTech\\Downloads\\platform-tools-latest-windows (1)\\platform-tools\\adb.exe';
const USERNAME = 'ChipTech';

// Global flag for stopping stress tests
global.stressStopped = false;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 700,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });
  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  mainWindow.webContents.openDevTools();
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Helper function to run ADB commands
async function runADB(command, options = {}) {
  try {
    const { stdout, stderr } = await execPromise(`"${ADB_PATH}" ${command}`, {
      maxBuffer: 1024 * 1024 * 10,
      ...options
    });
    return stdout || stderr;
  } catch (error) {
    throw new Error(`ADB error: ${error.message}`);
  }
}

// ============= TEMPERATURE DETECTION =============

async function getDeviceTemperature() {
  try {
    const thermalPaths = [
      'shell cat /sys/class/thermal/thermal_zone0/temp 2>/dev/null',
      'shell cat /sys/class/thermal/thermal_zone1/temp 2>/dev/null',
      'shell cat /sys/devices/virtual/thermal/thermal_zone0/temp 2>/dev/null',
      'shell dumpsys battery 2>/dev/null | findstr temperature'
    ];
    
    for (const path of thermalPaths) {
      try {
        const result = await runADB(path);
        const match = result.match(/\d+/);
        if (match) {
          let temp = parseInt(match[0]);
          if (temp > 1000) temp = Math.round(temp / 100);
          else if (temp > 100) temp = Math.round(temp / 10);
          if (temp > 20 && temp < 100) return temp;
        }
      } catch (e) {}
    }
    return 0;
  } catch (error) {
    return 0;
  }
}

// ============= DEVICE MANAGEMENT =============

ipcMain.handle('check-adb', async () => {
  try {
    await execPromise(`"${ADB_PATH}" version`);
    const output = await runADB('devices');
    const lines = output.split('\n').filter(line => line.includes('device') && !line.includes('List'));
    const devices = lines.map(line => {
      const parts = line.trim().split('\t');
      return { id: parts[0], state: parts[1] };
    });
    const hasDevice = devices.length > 0 && devices[0].state === 'device';
    return {
      adbFound: true,
      adbPath: ADB_PATH,
      hasDevice: hasDevice,
      devices: devices
    };
  } catch (error) {
    return { error: error.message };
  }
});

ipcMain.handle('get-device-info', async () => {
  try {
    const commands = {
      model: 'shell getprop ro.product.model',
      brand: 'shell getprop ro.product.brand',
      manufacturer: 'shell getprop ro.product.manufacturer',
      android: 'shell getprop ro.build.version.release',
      sdk: 'shell getprop ro.build.version.sdk',
      build: 'shell getprop ro.build.display.id'
    };
    
    const info = {};
    for (const [key, cmd] of Object.entries(commands)) {
      try {
        const result = await runADB(cmd);
        info[key] = result.trim() || 'N/A';
      } catch (e) {
        info[key] = 'N/A';
      }
    }
    
    try {
      const battery = await runADB('shell dumpsys battery | findstr level');
      const match = battery.match(/\d+/);
      info.battery = match ? match[0] : 'N/A';
    } catch (e) {
      info.battery = 'N/A';
    }
    
    const temp = await getDeviceTemperature();
    info.temperature = temp > 0 ? temp.toString() : 'N/A';
    
    return info;
  } catch (error) {
    return { error: error.message };
  }
});

// ============= BASIC TESTS =============

ipcMain.handle('get-cpu-info', async () => {
  try {
    const output = await runADB('shell cat /proc/cpuinfo | findstr Processor');
    const lines = output.split('\n').filter(line => line.trim());
    return { 
      brand: lines.map(l => l.trim()).join(', ') || 'N/A', 
      cores: lines.length || 'N/A' 
    };
  } catch (error) {
    return { error: error.message };
  }
});

ipcMain.handle('get-cpu-usage', async () => {
  try {
    const output = await runADB('shell dumpsys cpuinfo | findstr TOTAL');
    const match = output.match(/TOTAL:\s+(\d+\.?\d*)%/);
    return { usage: match ? match[1] : '0' };
  } catch (error) {
    return { error: error.message };
  }
});

ipcMain.handle('get-ram-usage', async () => {
  try {
    const output = await runADB('shell cat /proc/meminfo | findstr MemFree');
    const match = output.match(/\d+/);
    const freeMB = match ? Math.round(parseInt(match[0]) / 1024) : 0;
    
    const totalOut = await runADB('shell cat /proc/meminfo | findstr MemTotal');
    const totalMatch = totalOut.match(/\d+/);
    const totalMB = totalMatch ? Math.round(parseInt(totalMatch[0]) / 1024) : 1;
    
    const usedMB = totalMB - freeMB;
    const usedPercent = Math.round((usedMB / totalMB) * 100);
    
    return { totalMB, freeMB, usedMB, usedPercent };
  } catch (error) {
    return { error: error.message };
  }
});

ipcMain.handle('get-battery', async () => {
  try {
    const output = await runADB('shell dumpsys battery');
    const level = output.match(/level:\s+(\d+)/);
    const status = output.match(/status:\s+(\d+)/);
    const health = output.match(/health:\s+(\d+)/);
    const temp = output.match(/temperature:\s+(\d+)/);
    const volt = output.match(/voltage:\s+(\d+)/);
    
    const statusMap = { 1: 'Unknown', 2: 'Charging', 3: 'Discharging', 4: 'Not Charging', 5: 'Full' };
    const healthMap = { 1: 'Unknown', 2: 'Good', 3: 'Overheat', 4: 'Dead', 5: 'Over Voltage' };
    
    let temperature = 'N/A';
    if (temp) {
      const tempVal = parseInt(temp[1]);
      temperature = tempVal > 100 ? (tempVal / 10).toFixed(1) : tempVal.toFixed(1);
    }
    
    return {
      level: level ? level[1] : 'N/A',
      status: status ? statusMap[status[1]] : 'N/A',
      health: health ? healthMap[health[1]] : 'N/A',
      temperature: temperature,
      voltage: volt ? (parseInt(volt[1]) / 1000).toFixed(2) : 'N/A'
    };
  } catch (error) {
    return { error: error.message };
  }
});

// ============= REAL CPU STRESS TEST - USING ACTUAL SHELL COMMANDS =============

ipcMain.handle('start-cpu-stress', async (event, duration = 30) => {
  try {
    global.stressStopped = false;
    const startTime = Date.now();
    const endTime = startTime + (duration * 1000);
    let iteration = 0;
    let peakCPU = 0;
    let peakTemp = 0;
    
    // Get number of CPU cores
    let cores = 4;
    try {
      const coreOutput = await runADB('shell cat /proc/cpuinfo | grep processor | wc -l');
      const coreMatch = coreOutput.match(/\d+/);
      if (coreMatch) cores = parseInt(coreMatch[0]);
    } catch (e) {}
    
    event.sender.send('stress-update', {
      type: 'start',
      test: 'CPU',
      message: `🔥 Starting REAL CPU Stress Test for ${duration} seconds...`,
      timestamp: new Date().toLocaleTimeString()
    });
    
    event.sender.send('stress-update', {
      type: 'info',
      message: `📊 Testing ${cores} CPU cores at maximum capacity`,
      timestamp: new Date().toLocaleTimeString()
    });
    
    event.sender.send('stress-update', {
      type: 'info',
      message: `⚡ The phone should get HOT - this is normal!`,
      timestamp: new Date().toLocaleTimeString()
    });
    
    // Create a stress script that runs directly on the device
    // This uses a while loop with heavy math that actually stresses the CPU
    const stressScript = `
      # Kill any existing stress processes
      pkill -f "stress_loop" 2>/dev/null
      
      # Create a function that does heavy CPU work
      stress_loop() {
        local i=0
        while true; do
          i=$((i+1))
          # Heavy math operations to stress CPU
          for x in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do
            for y in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do
              echo $((x*y*x*y*x*y*x*y*x*y)) > /dev/null
            done
          done
        done
      }
      
      # Start stress on all cores
      export -f stress_loop
      for core in $(seq 1 ${cores}); do
        stress_loop &
      done
      
      # Keep running until killed
      sleep 999999
    `;
    
    // Start the stress process in the background
    let stressProcess = null;
    try {
      // Run the stress script in a way that keeps it alive
      await runADB(`shell "nohup sh -c '${stressScript.replace(/\n/g, ' ')}' > /dev/null 2>&1 &"`);
      
      // Give it a moment to start
      await new Promise(resolve => setTimeout(resolve, 1000));
    } catch (e) {
      // If the complex script fails, use a simpler but effective approach
      await runADB(`shell "nohup sh -c 'while true; do for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do for j in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do echo \\$((i*j*i*j)) > /dev/null; done; done; done' > /dev/null 2>&1 &"`);
    }
    
    // Monitor CPU usage during the test
    while (Date.now() < endTime && !global.stressStopped) {
      iteration++;
      const loopStart = Date.now();
      
      // Wait a bit to let CPU usage build up
      await new Promise(resolve => setTimeout(resolve, 300));
      
      try {
        // Get CPU usage
        const cpuUsage = await runADB('shell dumpsys cpuinfo | findstr TOTAL');
        const cpuMatch = cpuUsage.match(/TOTAL:\s+(\d+\.?\d*)%/);
        const cpuPercent = cpuMatch ? parseFloat(cpuMatch[1]) : 0;
        if (cpuPercent > peakCPU) peakCPU = cpuPercent;
        
        // Get temperature
        const temperature = await getDeviceTemperature();
        if (temperature > peakTemp) peakTemp = temperature;
        
        const tempDisplay = temperature > 0 ? `${temperature}°C` : 'N/A';
        const elapsed = Math.round((Date.now() - startTime) / 1000);
        const progress = Math.min(100, Math.round((elapsed / duration) * 100));
        
        // Determine status based on CPU usage
        let status = '';
        let statusType = 'info';
        if (cpuPercent < 30) {
          status = '⚠️ WARNING: CPU not responding to stress! Check for throttling.';
          statusType = 'warning';
        } else if (cpuPercent > 80) {
          status = '✅ CPU is working at maximum capacity!';
          statusType = 'success';
        } else if (cpuPercent > 50) {
          status = '🔄 CPU is under moderate stress';
          statusType = 'info';
        }
        
        event.sender.send('stress-update', {
          type: 'progress',
          test: 'CPU',
          iteration: iteration,
          cpuUsage: cpuPercent.toFixed(1),
          temperature: tempDisplay,
          elapsed: elapsed,
          progress: progress,
          status: status,
          statusType: statusType,
          message: `🔄 Iter ${iteration}: CPU ${cpuPercent.toFixed(1)}% | Temp ${tempDisplay}`
        });
        
        if (status) {
          event.sender.send('stress-update', {
            type: statusType,
            message: status,
            timestamp: new Date().toLocaleTimeString()
          });
        }
      } catch (e) {
        event.sender.send('stress-update', {
          type: 'progress',
          test: 'CPU',
          iteration: iteration,
          elapsed: Math.round((Date.now() - startTime) / 1000),
          message: `🔄 Iter ${iteration}`
        });
      }
    }
    
    // Kill the stress process
    try {
      await runADB('shell pkill -f "stress_loop"');
      await runADB('shell pkill -f "while true"');
    } catch (e) {}
    
    // Determine overall health
    let healthStatus = '';
    let healthType = 'success';
    if (peakCPU < 30) {
      healthStatus = '❌ FAIL: CPU could not reach high usage - Hardware issue or severe throttling!';
      healthType = 'error';
    } else if (peakCPU < 50) {
      healthStatus = '⚠️ WARNING: CPU reached only moderate usage - Possible thermal throttling';
      healthType = 'warning';
    } else if (peakCPU > 80) {
      healthStatus = '✅ PASS: CPU reached peak performance! No issues detected.';
      healthType = 'success';
    } else {
      healthStatus = '✅ PASS: CPU seems to be working normally';
      healthType = 'success';
    }
    
    if (peakTemp > 70) {
      healthStatus += ' 🔥 WARNING: High temperature - Device may be overheating!';
      healthType = 'warning';
    }
    
    // Send completion
    event.sender.send('stress-update', {
      type: 'complete',
      test: 'CPU',
      message: `✅ CPU Stress test completed!`,
      timestamp: new Date().toLocaleTimeString(),
      totalIterations: iteration,
      duration: duration,
      peakCPU: peakCPU.toFixed(1),
      peakTemp: peakTemp > 0 ? peakTemp.toFixed(1) : 'N/A',
      cores: cores,
      healthStatus: healthStatus,
      healthType: healthType
    });
    
    return { success: true, iterations: iteration, peakCPU: peakCPU };
    
  } catch (error) {
    // Kill stress processes on error
    try {
      await runADB('shell pkill -f "stress_loop"');
      await runADB('shell pkill -f "while true"');
    } catch (e) {}
    
    event.sender.send('stress-update', {
      type: 'error',
      message: `❌ Stress test error: ${error.message}`,
      timestamp: new Date().toLocaleTimeString()
    });
    return { success: false, error: error.message };
  }
});

// ============= STOP STRESS TEST =============

ipcMain.handle('stop-stress', async () => {
  global.stressStopped = true;
  try {
    await runADB('shell pkill -f "stress_loop"');
    await runADB('shell pkill -f "while true"');
    await runADB('shell rm -f /sdcard/stress_*.tmp');
  } catch (e) {}
  return { success: true };
});

// ============= OTHER FEATURES =============

ipcMain.handle('take-screenshot', async () => {
  try {
    const timestamp = Date.now();
    const filename = `screenshot_${timestamp}.png`;
    const desktopPath = `C:\\Users\\${USERNAME}\\Desktop\\${filename}`;
    
    await runADB(`shell screencap /sdcard/${filename}`);
    await runADB(`pull /sdcard/${filename} "${desktopPath}"`);
    await runADB(`shell rm /sdcard/${filename}`);
    
    return { success: true, path: desktopPath };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-logcat', async () => {
  try {
    const output = await runADB('logcat -d -v time | tail -n 50', { maxBuffer: 1024 * 1024 * 10 });
    return { success: true, logs: output };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('run-performance', async () => {
  try {
    const results = [];
    
    const start = Date.now();
    await runADB('shell "for i in 1 2 3 4 5; do echo; done"');
    const cpuTime = Date.now() - start;
    results.push(`CPU Response Time: ${cpuTime}ms`);
    
    const mem = await runADB('shell cat /proc/meminfo | findstr MemTotal');
    results.push(`Total RAM: ${mem.trim()}`);
    
    const storage = await runADB('shell df -h /data');
    const storageLines = storage.split('\n');
    const dataLine = storageLines.find(line => line.includes('/data'));
    if (dataLine) {
      const parts = dataLine.trim().split(/\s+/);
      results.push(`Storage Total: ${parts[1] || 'N/A'}`);
      results.push(`Storage Used: ${parts[2] || 'N/A'}`);
      results.push(`Storage Available: ${parts[3] || 'N/A'}`);
    }
    
    const battery = await runADB('shell dumpsys battery | findstr level');
    results.push(`Battery: ${battery.trim()}`);
    
    return { success: true, results };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('restart-phone', async () => {
  try {
    await runADB('reboot');
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('reboot-recovery', async () => {
  try {
    await runADB('reboot recovery');
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('reboot-bootloader', async () => {
  try {
    await runADB('reboot bootloader');
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});