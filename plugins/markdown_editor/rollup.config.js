import { nodeResolve } from '@rollup/plugin-node-resolve';
import terser from '@rollup/plugin-terser';

export default {
    input: 'javascript/index.js',
    output: [
        {
            file: 'markdown_editor.min.js',
            format: 'es',
            plugins: [terser()],
        },
    ],
    plugins: [nodeResolve()],
};
