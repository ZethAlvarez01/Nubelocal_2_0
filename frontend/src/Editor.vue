<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { basicSetup } from 'codemirror'
import { EditorView, keymap } from '@codemirror/view'
import { Compartment, EditorState } from '@codemirror/state'
import { oneDark } from '@codemirror/theme-one-dark'
import { python } from '@codemirror/lang-python'
import { javascript } from '@codemirror/lang-javascript'
import { json } from '@codemirror/lang-json'
import { html } from '@codemirror/lang-html'
import { css } from '@codemirror/lang-css'
import { markdown } from '@codemirror/lang-markdown'
import { watch } from 'vue'
const props = defineProps({ text: String, ext: String, editing: Boolean })
const emit = defineEmits(['change', 'save'])
const el = ref(null)
const access = new Compartment()
const mode = () => [EditorState.readOnly.of(!props.editing), EditorView.editable.of(props.editing)]
let view
onMounted(() => {
  const syntax = {
    py: python,
    json,
    js: javascript,
    jsx: () => javascript({ jsx: true }),
    ts: () => javascript({ typescript: true }),
    html,
    vue: html,
    css,
    md: markdown,
  }[props.ext]
  view = new EditorView({
    doc: props.text,
    parent: el.value,
    extensions: [
      basicSetup,
      oneDark,
      access.of(mode()),
      syntax ? syntax() : [],
      keymap.of([
        {
          key: 'Mod-s',
          run: () => {
            if (props.editing) emit('save')
            return true
          },
        },
      ]),
      EditorView.updateListener.of((u) => {
        if (u.docChanged) emit('change', u.state.doc.toString())
      }),
      EditorView.theme({
        '&': { height: '100%', backgroundColor: '#100b15' },
        '.cm-gutters': { backgroundColor: '#100b15', border: 'none', color: '#5f566c' },
        '.cm-scroller': { fontFamily: 'Consolas,monospace', fontSize: '14px', lineHeight: '1.7' },
        '.cm-content': { padding: '18px 0' },
      }),
    ],
  })
  if (props.editing) view.focus()
})
watch(
  () => props.editing,
  () => {
    view.dispatch({ effects: access.reconfigure(mode()) })
    if (props.editing) view.focus()
  },
)
onBeforeUnmount(() => view?.destroy())
</script>
<template><div ref="el" class="editor"></div></template>
