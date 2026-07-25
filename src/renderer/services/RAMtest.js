const { ipcRenderer } = require('electron');

class RAMTest {
  constructor(logger) {
    this.logger = logger;
  }

  async runTest() {
    this.logger.header('=== RAM Test ===');
    
    try {
      this.logger.info('📊 Getting RAM information...');
      const info = await ipcRenderer.invoke('get-device-info');
      
      if (info.totalRam) {
        const totalMatch = info.totalRam.match(/\d+/);
        if (totalMatch) {
          const totalMB = Math.round(parseInt(totalMatch[0]) / 1024);
          this.logger.info(`  Total RAM: ${totalMB} MB`);
        }
      }
      
      if (info.freeRam) {
        const freeMatch = info.freeRam.match(/\d+/);
        if (freeMatch) {
          const freeMB = Math.round(parseInt(freeMatch[0]) / 1024);
          this.logger.info(`  Free RAM: ${freeMB} MB`);
        }
      }
      
      this.logger.info('📈 Getting RAM usage...');
      const usage = await ipcRenderer.invoke('get-ram-usage');
      if (usage.total && usage.used) {
        const usedPercent = ((usage.used / usage.total) * 100).toFixed(1);
        this.logger.info(`  RAM Usage: ${usedPercent}%`);
        this.logger.info(`  Used: ${usage.used} MB / ${usage.total} MB`);
      }
      
      this.logger.success('✅ RAM test completed');
      
    } catch (error) {
      this.logger.error(`RAM test failed: ${error.message}`);
    }
    
    this.logger.info('=== End RAM Test ===');
  }
}

module.exports = RAMTest;