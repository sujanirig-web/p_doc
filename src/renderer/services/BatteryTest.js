class BatteryTest {
  constructor(logger) {
    this.logger = logger;
  }

  async runTest() {
    this.logger.header('=== Battery Test ===');
    
    try {
      const battery = await ipcRenderer.invoke('get-battery-details');
      
      if (battery.error) {
        throw new Error(battery.error);
      }
      
      this.logger.info(`🔋 Battery Level: ${battery.level}%`);
      this.logger.info(`📊 Status: ${battery.status}`);
      this.logger.info(`💚 Health: ${battery.health}`);
      this.logger.info(`🌡️ Temperature: ${battery.temperature}°C`);
      this.logger.info(`⚡ Voltage: ${battery.voltage}V`);
      
      if (battery.level < 20) {
        this.logger.warning('⚠️ Battery is low!');
      }
      if (battery.status === 'Charging') {
        this.logger.success('✅ Battery is charging');
      } else if (battery.status === 'Discharging') {
        this.logger.warning('⚠️ Battery is discharging');
      }
      
      this.logger.success('✅ Battery test completed');
      
    } catch (error) {
      this.logger.error(`Battery test failed: ${error.message}`);
    }
    
    this.logger.info('=== End Battery Test ===');
  }
}

module.exports = BatteryTest;