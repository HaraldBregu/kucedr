import { readLogins } from '../../../../src/main/browser/csv';

const expected = [{ url: 'https://a.example/', username: 'sam', password: 'p1' }];

it.each([
	['Chrome', 'name,url,username,password,note\nA,https://a.example/,sam,p1,hi'],
	[
		'Firefox',
		'"url","username","password","httpRealm","formActionOrigin","guid"\r\n"https://a.example/","sam","p1","","https://login.a.example","{1}"\r\n',
	],
	['Safari', 'Title,URL,Username,Password,Notes,OTPAuth\nA,https://a.example/,sam,p1,,'],
	[
		'Bitwarden',
		'folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp\n,,login,A,,,0,https://a.example/,sam,p1,',
	],
	['KeePassXC', '"Group","Title","Username","Password","URL","Notes"\n"Root","A","sam","p1","https://a.example/",""'],
	['a file with a byte order mark', '\ufeff"url","username","password"\n"https://a.example/","sam","p1"'],
	['a form action before the site', 'action_url,signon_url,user_name,password\nhttps://evil.example/,https://a.example/,sam,p1'],
])('reads the export of %s', (_name, text) => {
	expect(readLogins(text)).toEqual(expected);
});

it('reads the user names of an export of KeePass', () => {
	const text = '"Account","Login Name","Password","Web Site","Comments"\n"A","sam","p1","https://a.example/",""';
	expect(readLogins(text)).toEqual(expected);
});

it('keeps quotes, commas, line breaks and spaces of a password', () => {
	const text = 'url,username,password\nhttps://a.example/, sam ,"a ""b"",\r\nc "\nhttps://b.example/,jo, x ';
	expect(readLogins(text)).toEqual([
		{ url: 'https://a.example/', username: 'sam', password: 'a "b",\r\nc ' },
		{ url: 'https://b.example/', username: 'jo', password: ' x ' },
	]);
});

it('leaves out rows without a password or a web address, and rows cut short', () => {
	const text = [
		'url,username,password',
		'https://a.example/,sam,',
		'android://hash@com.example/,sam,p1',
		'javascript:alert(1),sam,p1',
		'https://a.example/',
		'',
		' , , ',
		'https://a.example/,sam,p1',
	].join('\n');
	expect(readLogins(text)).toEqual(expected);
});

it.each([
	['nothing', ''],
	['only a header', 'url,username,password'],
	['no password column', 'url,username\nhttps://a.example/,sam'],
	['no site column', 'name,username,password\nA,sam,p1'],
	['no table', '{"json":true}'],
])('reads no login from a file with %s', (_name, text) => {
	expect(readLogins(text)).toEqual([]);
});
