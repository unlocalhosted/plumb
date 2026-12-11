const TEMPLATE = '<p>Hello</p>';
function frame() { return '<div class="frame"></div>'; }
document.body.innerHTML = TEMPLATE;
document.querySelector('#x').innerHTML = frame();
