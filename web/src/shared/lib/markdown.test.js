import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown as md, safeUrl } from './markdown.js';

test('paragraphs, headings and rules', () => {
  assert.equal(md('Hello\nworld\n\nNext'), '<p>Hello\nworld</p>\n<p>Next</p>');
  assert.equal(md('## Plan ##'), '<h2>Plan</h2>');
  assert.equal(md('Title\n==='), '<h1>Title</h1>');
  assert.equal(md('a\n\n---\n\nb'), '<p>a</p>\n<hr>\n<p>b</p>');
  assert.equal(md('#nope'), '<p>#nope</p>');
});

test('emphasis, strike, code and breaks', () => {
  assert.equal(md('**bold** and *it* and _it_ and ~~gone~~'),
    '<p><strong>bold</strong> and <em>it</em> and <em>it</em> and <del>gone</del></p>');
  assert.equal(md('***both***'), '<p><strong><em>both</em></strong></p>');
  assert.equal(md('snake_case_name and 2 * 3 * 4'), '<p>snake_case_name and 2 * 3 * 4</p>');
  assert.equal(md('`a <b>` and `` x ` y ``'), '<p><code>a &lt;b&gt;</code> and <code>x ` y</code></p>');
  assert.equal(md('`*not em*`'), '<p><code>*not em*</code></p>');
  assert.equal(md('line  \nnext\\\nlast'), '<p>line<br>\nnext<br>\nlast</p>');
  assert.equal(md('\\*literal\\*'), '<p>*literal*</p>');
});

test('fenced code keeps its text and language', () => {
  assert.equal(md('```go\nfunc main() {}\n<x>\n```'),
    '<pre><code class="language-go">func main() {}\n&lt;x&gt;\n</code></pre>');
  assert.equal(md('~~~\nunclosed'), '<pre><code>unclosed\n</code></pre>');
  assert.equal(md('```"><script>\nx\n```'), '<pre><code>x\n</code></pre>');
});

test('lists: tight, loose, ordered, nested and tasks', () => {
  assert.equal(md('- a\n- b'), '<ul>\n<li>a</li>\n<li>b</li>\n</ul>');
  assert.equal(md('- a\n\n- b'), '<ul>\n<li><p>a</p></li>\n<li><p>b</p></li>\n</ul>');
  assert.equal(md('3. c\n4. d'), '<ol start="3">\n<li>c</li>\n<li>d</li>\n</ol>');
  assert.equal(md('- a\n  - b\n- c'), '<ul>\n<li>a\n<ul>\n<li>b</li>\n</ul></li>\n<li>c</li>\n</ul>');
  assert.equal(md('- [ ] todo\n- [x] done'),
    '<ul>\n<li class="task"><input type="checkbox" disabled> todo</li>\n' +
      '<li class="task"><input type="checkbox" disabled checked> done</li>\n</ul>');
  assert.equal(md('- a\nlazy'), '<ul>\n<li>a\nlazy</li>\n</ul>');
  assert.equal(md('In\n2019. it rained'), '<p>In\n2019. it rained</p>');
  assert.equal(md('- a\n* b'), '<ul>\n<li>a</li>\n</ul>\n<ul>\n<li>b</li>\n</ul>');
});

test('block quotes nest other blocks', () => {
  assert.equal(md('> **note**\n> - x'), '<blockquote>\n<p><strong>note</strong></p>\n<ul>\n<li>x</li>\n</ul>\n</blockquote>');
});

test('tables with alignment and escaped pipes', () => {
  assert.equal(md('| a | b |\n|:--|--:|\n| `x|y` | 1 \\| 2 |'),
    '<table>\n<thead><tr><th class="align-left">a</th><th class="align-right">b</th></tr></thead>\n' +
      '<tbody><tr><td class="align-left"><code>x|y</code></td><td class="align-right">1 | 2</td></tr></tbody>\n</table>');
  assert.equal(md('a | b\n--|--|--'), '<p>a | b\n--|--|--</p>');
});

test('links, images and bare URLs', () => {
  assert.equal(md('[docs](/d/1 "Read")'), '<p><a href="/d/1" title="Read">docs</a></p>');
  assert.equal(md('[x](https://e.com/a_(b))'),
    '<p><a href="https://e.com/a_(b)" target="_blank" rel="noopener noreferrer nofollow">x</a></p>');
  assert.equal(md('see https://e.com/x.'),
    '<p>see <a href="https://e.com/x" target="_blank" rel="noopener noreferrer nofollow">https://e.com/x</a>.</p>');
  assert.equal(md('<me@e.com>'), '<p><a href="mailto:me@e.com">me@e.com</a></p>');
  assert.equal(md('![a *b*](/i.png)'), '<p><img src="/i.png" alt="a b"></p>');
  assert.equal(md('[a [b] c](/x)'), '<p><a href="/x">a [b] c</a></p>');
  assert.equal(md('[[x](/i)](/o)'), '<p><a href="/o">[x](/i)</a></p>');
});

test('HTML in the source is text', () => {
  assert.equal(md('<script>alert(1)</script>'), '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
  assert.equal(md('<img src=x onerror=alert(1)>'), '<p>&lt;img src=x onerror=alert(1)&gt;</p>');
  assert.equal(md('**<b>**'), '<p><strong>&lt;b&gt;</strong></p>');
});

test('unsafe URLs never become links or images', () => {
  assert.equal(md('[x](javascript:alert(1))'), '<p>x</p>');
  assert.equal(safeUrl('JaVa\tScRiPt:alert(1)'), null);
  assert.equal(safeUrl(' \x01javascript:alert(1)'), null);
  assert.equal(md('[x](<java script:alert(1)>)'), '<p>x</p>');
  assert.equal(md('[x](data:text/html,<script>)'), '<p>x</p>');
  assert.equal(md('[x](vbscript:msgbox)'), '<p>x</p>');
  assert.equal(md('<javascript:alert(1)>'), '<p>&lt;javascript:alert(1)&gt;</p>');
  assert.equal(md('![x](javascript:alert(1))'), '<p>x</p>');
  assert.equal(md('![x](mailto:a@b.c)'), '<p>x</p>');
  assert.equal(md('[x](/a "\\" onmouseover=\\"alert(1)")'),
    '<p><a href="/a" title="&quot; onmouseover=&quot;alert(1)">x</a></p>');
  assert.equal(md('[x](/a"onclick="b)'), '<p><a href="/a&quot;onclick=&quot;b">x</a></p>');
  assert.equal(safeUrl('&#106;avascript:x'), '&#106;avascript:x');
});
