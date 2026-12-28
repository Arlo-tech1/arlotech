import base64, hashlib, importlib.util, json, os, pathlib, tempfile, unittest, contextlib, io
SCRIPT=pathlib.Path(__file__).resolve().parents[1]/"scripts"/"publish-editorial.py"
spec=importlib.util.spec_from_file_location("publisher",SCRIPT);p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p)
WHITE=base64.b64decode("UklGRkQAAABXRUJQVlA4TDcAAAAvr0SdAAfQ//73v/8BIUHi//U2Ivqf8Z///Oc///nPf/7zn//85z//+c9//vOf//znP//5z/9zAA==")
BLUE=base64.b64decode("UklGRkIAAABXRUJQVlA4TDYAAAAvr0SdAAcQ0f/+B4QEif/X24jof8Z//vOf//znP//5z3/+85///Oc///nPf/7zn//85z//zwE=")
class Publisher(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.root=pathlib.Path(self.temp.name);self.site=self.root/"site";self.backup=self.root/"backups";self.q=self.root/"queue"
        for d in [self.site/"api",self.site/"uploads",self.site/"seo-pages"/"blog",self.q/"covers"]:d.mkdir(parents=True)
        self.old=[{"slug":"existing","title":"Keep this article","content":"Original","status":"draft","other":True}]
        self.file=self.site/"api"/"posts.json";self.file.write_text(json.dumps(self.old))
        self.original=self.file.read_bytes()
        self.doc={"version":1,"mode":"publish","batch_id":"2027-01-01","articles":[self.article("new-guide",WHITE)]}
        self.save()
    def tearDown(self):self.temp.cleanup()
    def article(self,slug,cover):
        path=self.q/"covers"/(slug+".webp");path.write_bytes(cover)
        content="".join("<h2>Example section "+str(i)+"</h2><p>"+("A meaningful hypothetical business example for the publishing unit test. "*18)+"</p>" for i in range(4))+"<p><a href='https://example.com/a'>A</a><a href='https://example.com/b'>B</a><a href='/contact'>Contact</a></p>"
        return {"slug":slug,"title":"Example article "+slug,"excerpt":"Example editorial article description for tests.","category":"Business","readTime":"4 min read","content":content,"imageAlt":"Original cover illustration","imageCredit":"Arlotech","imageLicense":"Original","imageFile":"covers/"+slug+".webp","imageSha256":hashlib.sha256(cover).hexdigest()}
    def save(self): (self.q/"manifest.json").write_text(json.dumps(self.doc))
    def publish(self):
        doc,rows=p.parse_batch(self.q)
        with contextlib.redirect_stdout(io.StringIO()) as out:p.publish(self.site,self.backup,doc,rows)
        return json.loads(out.getvalue())
    def unchanged(self):
        self.assertEqual(self.file.read_bytes(),self.original);self.assertFalse(list((self.site/"uploads").iterdir()));self.assertFalse(self.backup.exists())
    def test_probe_no_writes(self):
        self.doc.update(mode="probe",articles=[]); self.save();self.assertEqual(self.publish()["writes"],0);self.unchanged()
    def test_append_backup_and_retry(self):
        first=self.publish();self.assertEqual(first["created"],["new-guide"]);posts=json.loads(self.file.read_bytes());self.assertEqual(posts[1:],self.old)
        self.assertEqual(posts[0]["author"],p.AUTHOR);self.assertEqual(posts[0]["status"],"published")
        self.assertEqual(len(list(self.backup.iterdir())),1);self.assertEqual(next(self.backup.iterdir()).read_bytes(),self.original)
        self.assertEqual(self.publish()["skipped"],["new-guide"]);self.assertEqual(len(list(self.backup.iterdir())),1);self.assertEqual(len(list((self.site/"uploads").iterdir())),1)
    def test_existing_draft_conflict(self):
        self.doc["articles"][0]=self.article("existing",WHITE);self.save()
        with self.assertRaisesRegex(ValueError,"slug conflict"):self.publish()
        self.unchanged()
    def test_existing_legacy_conflict(self):
        (self.site/"seo-pages"/"blog"/"new-guide.html").write_text("legacy")
        with self.assertRaisesRegex(ValueError,"Historical"):self.publish()
        self.unchanged()
    def test_duplicate_within_batch(self):
        self.doc["articles"].append(self.doc["articles"][0]);self.save()
        with self.assertRaisesRegex(ValueError,"Duplicate"):self.publish()
        self.unchanged()
    def test_untrusted_html(self):
        self.doc["articles"][0]["content"] += '<script>alert(1)</script>';self.save()
        with self.assertRaisesRegex(ValueError,"Forbidden HTML"):self.publish()
        self.unchanged()
    def test_bad_link(self):
        self.doc["articles"][0]["content"] += '<p><a href="javascript:alert(1)">bad</a></p>';self.save()
        with self.assertRaisesRegex(ValueError,"Invalid article link"):self.publish()
        self.unchanged()
    def test_cover_digest_mismatch(self):
        (self.q/"covers"/"new-guide.webp").write_bytes(BLUE)
        with self.assertRaisesRegex(ValueError,"digest"):self.publish()
        self.unchanged()
    def test_cover_symlink(self):
        f=self.q/"covers"/"new-guide.webp"; f.unlink();f.symlink_to(self.file)
        with self.assertRaisesRegex(ValueError,"unsafe file"):self.publish()
        self.unchanged()
    def test_corrupt_store_preserved(self):
        self.file.write_bytes(b"{bad");raw=self.file.read_bytes()
        with self.assertRaises(ValueError):self.publish()
        self.assertEqual(self.file.read_bytes(),raw);self.assertFalse(list((self.site/"uploads").iterdir()))
    def test_existing_article_altered_conflict(self):
        self.publish();data=json.loads(self.file.read_text());data[0]["content"]="Owner changed article";self.file.write_text(json.dumps(data));before=self.file.read_bytes()
        with self.assertRaisesRegex(ValueError,"slug conflict"):self.publish()
        self.assertEqual(self.file.read_bytes(),before)
if __name__=="__main__":unittest.main()
