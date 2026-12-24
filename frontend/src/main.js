import { createApp } from 'vue'
import '@fontsource-variable/dm-sans'
import './style.css'
import App from './App.vue'
import T from './T.vue'

createApp(App).component('T', T).mount('#app')
