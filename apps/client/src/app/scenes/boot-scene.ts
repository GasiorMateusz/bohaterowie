import Phaser from 'phaser'

export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot')
  }

  create(): void {
    this.add
      .text(0, 0, 'Bohaterowie — POC', {
        color: '#f4f6f7',
        fontFamily: 'sans-serif',
        fontSize: '24px',
      })
      .setOrigin(0.5)
      .setPosition(this.scale.width / 2, this.scale.height / 2)
  }
}
