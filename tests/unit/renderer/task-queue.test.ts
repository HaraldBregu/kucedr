import { unfinished } from '../../../src/renderer/src/pages/settings/pages/tasks/edit/unfinished';

it('leaves out what the task finished while its form was open', () => {
	expect(unfinished('one\ntwo\nthree\nfour', 'one\ntwo\nthree', 'three')).toEqual(['three', 'four']);
});

it('keeps an item typed twice when only one of the two was finished', () => {
	expect(unfinished('same\nsame\nother', 'same\nsame\nother', 'same\nother')).toEqual(['same', 'other']);
});

it('keeps every item when nothing was finished, also ones taken out and added by hand', () => {
	expect(unfinished('two\nnew', 'one\ntwo', 'one\ntwo')).toEqual(['two', 'new']);
});
