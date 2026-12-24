import Phaser from 'phaser'
import { BootScene } from './app/scenes/boot-scene.js'
import './style.css'

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game-container',
  backgroundColor: '#17202a',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 480,
    height: 854,
  },
  scene: [BootScene],
})
