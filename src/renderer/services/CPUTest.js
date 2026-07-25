const { ipcRenderer } = require('electron');

class CPUTest {
  constructor(logger) {
    this.logger = logger;
  }

  async runTest() {
    this.logger.header('=== CPU Test ===');
    
    try {
      this.logger.info('📊 Getting CPU information...');
      const info = await ipcRenderer.invoke('get-device-info');
      
      if (info.cpuInfo) {
        const cpuLines = info.cpuInfo.split('\n');
        cpuLines.forEach(line => {
          if (line.trim()) this.logger.info(`  ${line.trim()}`);
        });
      }
      
      this.logger.info('📈 Getting CPU usage...');
      const usage = await ipcRenderer.invoke('get-cpu-usage');
      if (usage.usage) {
        this.logger.info(`  CPU Usage: ${usage.usage}%`);
      }
      
      this.logger.success('✅ CPU test completed');
      
    } catch (error) {
      this.logger.error(`CPU test failed: ${error.message}`);
    }
    
    this.logger.info('=== End CPU Test ===');
  }
}

module.exports = CPUTest;