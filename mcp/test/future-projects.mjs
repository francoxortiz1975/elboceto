// Future projects: the stack, its order and the merge between the app and the cloud.
import { addProject, editProject, moveProject, removeProject, projectsOf } from '../../src/lib/futureProjects.js';
import { mergePlans } from '../../src/lib/areaPlanMerge.js';

const check = (name, ok) => console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
const titles = (p) => projectsOf(p).map((x) => x.title).join(',');
let plan = { items: [], areas: [] };
['a', 'b', 'c'].forEach((t) => { plan = addProject(plan, { title: t }, t); });
check('keeps the order they were added in', titles(plan) === 'a,b,c');
check('moves up', titles(moveProject(plan, 'c', -1)) === 'a,c,b');
check('the first cannot go higher', moveProject(plan, 'a', -1) === plan);
check('removes one', titles(removeProject(plan, 'b')) === 'a,c');
const local = editProject(plan, 'a', { body: 'phone' });
const cloud = addProject(plan, { title: 'd' }, 'd');
const m = mergePlans(plan, local, cloud);
check('a page written here and a project added elsewhere both survive', titles(m) === 'a,b,c,d' && projectsOf(m)[0].body === 'phone');
check('the new order survives the merge', titles(mergePlans(plan, moveProject(plan, 'c', -1), cloud)).startsWith('a,c,b'));
check('projects that only exist in the cloud arrive', titles(mergePlans({ items: [] }, { items: [] }, cloud)) === 'a,b,c,d');
