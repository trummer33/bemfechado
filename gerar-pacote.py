#!/usr/bin/env python3
"""Gera PACOTE.md: todos os arquivos do projeto por caminho, com conteúdo completo."""
import os, subprocess
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IGNORAR_DIR = {'node_modules', '.next', '.git', 'screenshots-entrega'}
SEM_CONTEUDO = {'package-lock.json'}
LING = {'.ts': 'ts', '.tsx': 'tsx', '.sql': 'sql', '.json': 'json', '.mjs': 'js', '.css': 'css',
        '.md': 'markdown', '.svg': 'xml', '.py': 'python', '.txt': 'text', '.example': 'bash'}

def arquivos():
    out = []
    for d, dirs, files in os.walk(RAIZ):
        dirs[:] = sorted(x for x in dirs if x not in IGNORAR_DIR)
        for f in sorted(files):
            rel = os.path.relpath(os.path.join(d, f), RAIZ).replace(os.sep, '/')
            if rel == 'PACOTE.md' or rel.endswith('.tsbuildinfo') or (f.startswith('.env') and f != '.env.example'):
                continue
            out.append(rel)
    return out

def main():
    fs = arquivos()
    corpo = open(os.path.join(RAIZ, 'scripts', 'pacote-cabecalho.md'), encoding='utf-8').read()
    partes = [corpo, '\n## Árvore de arquivos\n\n```text\n' + '\n'.join(fs) + '\n```\n',
              '\n## Conteúdo completo, por caminho\n']
    for rel in fs:
        if rel in SEM_CONTEUDO:
            partes.append(f'\n### `{rel}`\n\nGerado pelo `npm install` (versões travadas). Está no .zip; conteúdo omitido aqui por tamanho.\n')
            continue
        txt = open(os.path.join(RAIZ, rel), encoding='utf-8').read()
        ext = os.path.splitext(rel)[1] or os.path.basename(rel)
        lang = LING.get(ext, '')
        cerca = '````' if '```' in txt else '```'
        partes.append(f'\n### `{rel}`\n\n{cerca}{lang}\n{txt.rstrip()}\n{cerca}\n')
    open(os.path.join(RAIZ, 'PACOTE.md'), 'w', encoding='utf-8').write(''.join(partes))
    print(f'PACOTE.md: {len(fs)} arquivos')

main()
