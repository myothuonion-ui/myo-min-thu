const fs = require('fs');
let code = fs.readFileSync('components/CardSimpleLine.tsx', 'utf8');

const oldOption = `{renderWithUnderline(opt.text)}`;
const newOption = `<span className="mr-6 bg-slate-900 text-white rounded-full inline-flex items-center justify-center w-[90px] h-[90px] text-[60px] font-black">{opt.id}</span>
                                {renderWithUnderline(opt.text)}`;

code = code.replace(oldOption, newOption);
fs.writeFileSync('components/CardSimpleLine.tsx', code);
console.log('Fixed options in CardSimpleLine');
