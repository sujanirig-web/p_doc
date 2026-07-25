class Console {
  constructor(element) {
    this.element = element;
  }

  log(message, level = 'info') {
    const timestamp = new Date().toLocaleTimeString('en-US', { 
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
    
    const prefix = {
      info: 'ℹ️',
      success: '✅',
      warning: '⚠️',
      error: '❌',
      header: '━━━',
      device: '📱'
    };

    const messageElement = document.createElement('div');
    messageElement.className = `log-${level}`;
    const icon = prefix[level] || 'ℹ️';
    const displayMessage = level === 'header' ? `━━━ ${message} ━━━` : message;
    messageElement.textContent = `[${timestamp}] ${icon} ${displayMessage}`;
    
    this.element.appendChild(messageElement);
    this.element.scrollTop = this.element.scrollHeight;
  }

  info(message) { this.log(message, 'info'); }
  success(message) { this.log(message, 'success'); }
  warning(message) { this.log(message, 'warning'); }
  error(message) { this.log(message, 'error'); }
  header(message) { this.log(message, 'header'); }
  device(message) { this.log(message, 'device'); }

  clear() {
    this.element.innerHTML = '';
    this.info('Console cleared');
  }
}

module.exports = Console;