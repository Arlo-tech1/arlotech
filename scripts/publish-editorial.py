#!/usr/bin/env python3
"""Append reviewed journal batches only. CLI; no network, credentials, or web endpoint."""
import argparse, contextlib, datetime as dt, hashlib, json, os, re, stat, struct, tempfile, time
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*\Z")
BATCH = re.compile(r"\d{4}-\d{2}-\d{2}(?:-[a-z0-9]{1,20})?\Z")
ALLOWED = {"h2", "h3", "h4", "p", "ul", "ol", "li", "a", "strong", "em", "b", "i", "code", "blockquote", "br", "small"}
AUTHOR = "Christopher Segun Ekundayo"
MAX_BATCH = 20
MAX_IMAGE = 300_000
MAX_BODY = 100_000

def require(ok, msg):
    if not ok:
        raise ValueError(msg)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def read_regular(path, limit):
    require(path.is_file() and not path.is_symlink(), f"Missing or unsafe file: {path.name}")
    require(path.stat().st_size <= limit, f"File exceeds permitted size: {path.name}")
    return path.read_bytes()

def text_field(row, key, lo, hi):
    v = row.get(key)
    require(isinstance(v, str) and lo <= len(v.strip()) <= hi and not any(ord(c)<32 for c in v), f"Invalid {key}")
    return v.strip()

def safe_link(v):
    if not isinstance(v,str) or not v or any(ord(c)<=32 for c in v) or "\\" in v: return False
    if v.startswith("/") and not v.startswith("//"): return True
    u=urlsplit(v)
    return u.scheme=="https" and bool(u.hostname) and not u.username and not u.password

class ArticleHTML(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack=[]; self.parts=[]; self.headings=0; self.links=0
    def handle_starttag(self, tag, attrs):
        require(tag in ALLOWED, f"Forbidden HTML tag: {tag}")
        if tag=="a":
            require(len(attrs)==1 and attrs[0][0]=="href" and safe_link(attrs[0][1]), "Invalid article link")
            self.links+=1
        else: require(not attrs, f"Forbidden HTML attributes: {tag}")
        if tag=="h2": self.headings+=1
        if tag!="br": self.stack.append(tag)
    def handle_startendtag(self, tag, attrs):
        require(tag=="br" and not attrs,"Invalid self-closing tag")
    def handle_endtag(self,tag):
        require(self.stack and self.stack.pop()==tag,"Unbalanced article HTML")
    def handle_data(self,data): self.parts.append(data)
    def handle_comment(self,data): raise ValueError("Article HTML comments not allowed")
    def handle_decl(self,decl): raise ValueError("Article HTML declarations not allowed")
    def handle_pi(self,data): raise ValueError("Article HTML processing instructions not allowed")
    def unknown_decl(self,data): raise ValueError("Unknown HTML declaration")
    def verify(self,body):
        self.feed(body);self.close()
        require(not self.stack,"Unclosed article HTML")
        require(self.headings>=4 and len(" ".join(self.parts).split())>=400 and self.links>=3,"Insufficient substantive article content")

def webp_dims(data):
    require(len(data)>=30 and data[:4]==b"RIFF" and data[8:12]==b"WEBP","Invalid WebP header")
    require(struct.unpack_from("<I",data,4)[0]+8==len(data),"Invalid WebP container length")
    i=12; dims=None; encoded=False
    while i+8<=len(data):
        typ=data[i:i+4]; size=struct.unpack_from("<I",data,i+4)[0]; start=i+8; end=start+size
        require(end<=len(data),"Truncated WebP chunk")
        d=data[start:end]
        if typ==b"VP8X":
            require(size==10 and not(d[0]&2),"Animated or invalid WebP")
            dims=(1+int.from_bytes(d[4:7],"little"),1+int.from_bytes(d[7:10],"little"))
        elif typ==b"VP8 ":
            require(size>=10 and d[3:6]==b"\x9d\x01\x2a","Invalid WebP image")
            vd=(int.from_bytes(d[6:8],"little")&0x3fff,int.from_bytes(d[8:10],"little")&0x3fff)
            require(dims is None or dims==vd,"WebP canvas/image dimensions differ")
            dims=vd; encoded=True
        elif typ==b"VP8L":
            require(size>=5 and d[0]==0x2f,"Invalid lossless WebP")
            bits=int.from_bytes(d[1:5],"little"); vd=((bits&0x3fff)+1,((bits>>14)&0x3fff)+1)
            require(dims is None or dims==vd,"WebP canvas/image dimensions differ")
            dims=vd; encoded=True
        elif typ in (b"ANIM",b"ANMF"): raise ValueError("Animated covers not allowed")
        i=end+(size&1)
    require(i==len(data) and encoded and dims==(1200,630),"Cover must be a complete 1200x630 WebP")
    return dims

def parse_batch(folder):
    doc=json.loads(read_regular(folder/"manifest.json",3_000_000))
    require(isinstance(doc,dict) and set(doc)=={"version","mode","batch_id","articles"} and doc["version"]==1,"Invalid batch manifest")
    require(isinstance(doc["batch_id"],str) and BATCH.fullmatch(doc["batch_id"]),"Invalid batch id")
    rows=doc["articles"]; require(isinstance(rows,list),"Invalid articles")
    if doc["mode"]=="probe":
        require(not rows,"Probe must contain no articles")
        return doc,[]
    require(doc["mode"]=="publish" and 1<=len(rows)<=MAX_BATCH,"Publish 1–20 reviewed articles per batch")
    slugs=set(); titles=set(); images=set(); contents=set(); prepared=[]
    for row in rows:
        require(isinstance(row,dict),"Invalid article")
        slug=text_field(row,"slug",5,100); require(SLUG.fullmatch(slug),"Invalid slug")
        title=text_field(row,"title",8,180); title_key=" ".join(title.casefold().split())
        require(slug not in slugs and title_key not in titles,"Duplicate slug/title in batch")
        slugs.add(slug);titles.add(title_key)
        excerpt=text_field(row,"excerpt",20,500)
        category=text_field(row,"category",2,60)
        read_time=text_field(row,"readTime",3,20); require(re.fullmatch(r"[1-9]\d? min read",read_time),"Invalid reading time")
        alt=text_field(row,"imageAlt",5,300);credit=text_field(row,"imageCredit",3,300);license_text=text_field(row,"imageLicense",3,500)
        body=row.get("content");require(isinstance(body,str) and 1000<=len(body.encode("utf-8"))<=MAX_BODY,"Invalid article body")
        ArticleHTML().verify(body)
        require(sha(body.encode()) not in contents,"Repeated article content");contents.add(sha(body.encode()))
        filename="covers/"+slug+".webp"; require(row.get("imageFile")==filename,"Cover path must match exact slug")
        cover_dir=folder/"covers";require(cover_dir.is_dir() and not cover_dir.is_symlink(),"Missing or unsafe cover directory")
        cover=read_regular(folder/filename,MAX_IMAGE);webp_dims(cover)
        cover_hash=sha(cover); require(row.get("imageSha256")==cover_hash and cover_hash not in images,"Cover digest mismatch or repeat")
        images.add(cover_hash)
        post={"slug":slug,"title":title,"excerpt":excerpt,"category":category,"readTime":read_time,"author":AUTHOR,"featured":False,"status":"published","image":"/uploads/journal-"+slug+"-"+cover_hash[:16]+".webp","imageAlt":alt,"content":body}
        digest=sha(json.dumps(post,sort_keys=True,ensure_ascii=False,separators=(",",":")).encode())
        prepared.append((post,digest,cover))
    return doc,prepared

@contextlib.contextmanager
def posts_lock(api):
    lock=api/".posts.lock"; deadline=time.monotonic()+10
    while True:
        try:
            fd=os.open(lock,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
            break
        except FileExistsError:
            require(time.monotonic()<deadline,"Blog store busy; no changes made")
            time.sleep(.05)
    try:
        with os.fdopen(fd,"w") as f: f.write(str(os.getpid()));f.flush()
        yield
    finally: lock.unlink(missing_ok=True)

def atomic_file(path,data,mode,replace):
    fd,temp=tempfile.mkstemp(prefix="."+path.name+".",suffix=".tmp",dir=path.parent)
    try:
        with os.fdopen(fd,"wb") as f:
            f.write(data); f.flush();os.fsync(f.fileno());os.fchmod(f.fileno(),mode)
        if replace: os.replace(temp,path)
        else: os.link(temp,path)
        if replace: temp=None
    finally:
        if temp: Path(temp).unlink(missing_ok=True)

def read_posts(site):
    api=site/"api"; file=api/"posts.json"
    require(api.is_dir() and not api.is_symlink(),"Unsafe or missing blog store directory")
    raw=read_regular(file,100_000_000)
    posts=json.loads(raw)
    require(isinstance(posts,list) and all(isinstance(p,dict) and isinstance(p.get("slug"),str) for p in posts),"Existing blog store is invalid")
    require(len({p["slug"] for p in posts})==len(posts),"Existing blog slugs collide; stop")
    return file,raw,posts

def publish(site,backup,doc,prepared):
    require(site.is_dir() and not site.is_symlink(),"Site root missing or unsafe")
    if doc["mode"]=="probe":
        _,_,posts=read_posts(site)
        print(json.dumps({"mode":"probe","existing_count":len(posts),"writes":0}))
        return
    upload=site/"uploads"; require(upload.is_dir() and not upload.is_symlink(),"Unsafe or missing existing uploads directory")
    api=site/"api"
    require(api.is_dir() and not api.is_symlink(),"Unsafe blog directory")
    with posts_lock(api):
        file,raw,posts=read_posts(site)
        by_slug={p["slug"]:p for p in posts}; titles={" ".join(str(p.get("title","")).casefold().split()) for p in posts}; fresh=[]; skipped=[]
        for post,digest,cover in prepared:
            current=by_slug.get(post["slug"])
            img=upload/Path(post["image"]).name
            if current:
                require(current.get("editorial_digest")==digest and current.get("status")=="published" and current.get("published",True) not in (False,0,"false") and all(current.get(k)==v for k,v in post.items()),"Existing slug conflict: "+post["slug"])
                require(read_regular(img,MAX_IMAGE)==cover,"Existing cover conflict: "+post["slug"])
                skipped.append(post["slug"]); continue
            require(" ".join(post["title"].casefold().split()) not in titles,"Existing title conflict: "+post["slug"])
            require(not (site/"seo-pages"/"blog"/(post["slug"]+".html")).exists(),"Historical static URL conflict: "+post["slug"])
            if img.exists() or img.is_symlink(): require(read_regular(img,MAX_IMAGE)==cover,"Cover path conflict: "+post["slug"])
            fresh.append((post,digest,cover,img))
        if not fresh:
            print(json.dumps({"mode":"publish","batch":doc["batch_id"],"created":[],"skipped":skipped,"existing_count":len(posts)}));return
        backup.mkdir(mode=0o700,parents=True,exist_ok=True)
        require(backup.is_dir() and not backup.is_symlink() and not (backup.stat().st_mode&0o077),"Backup directory is not private")
        stamp=dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%S")
        # Backup is outside webroot and preserves the exact pre-write bytes.
        require(site.resolve() not in backup.resolve().parents and backup.resolve()!=site.resolve(),"Backup is inside webroot")
        backup_path=backup/("journal-prepublish-"+stamp+"-"+doc["batch_id"]+"-"+str(os.getpid())+".json")
        atomic_file(backup_path,raw,0o600,False)
        now=dt.datetime.now(dt.timezone.utc); local=now+dt.timedelta(hours=1)
        date=f"{local.strftime('%B')} {local.day}, {local.year}"
        created_images=[]
        try:
            new=[]
            for post,digest,cover,img in fresh:
                if not img.exists():
                    atomic_file(img,cover,0o644,False);created_images.append(img)
                new.append({**post,"date":date,"updated_at":now.isoformat(),"editorial_batch":doc["batch_id"],"editorial_digest":digest})
            # Preserve existing records exactly as values, append by placing new articles first.
            payload=json.dumps(new+posts,ensure_ascii=False,indent=2).encode("utf-8")
            atomic_file(file,payload,stat.S_IMODE(file.stat().st_mode),True)
        except BaseException:
            # Covers are harmless if a commit was interrupted; don't delete a cover
            # from a potentially committed article. Preserve the backup for recovery.
            raise
        print(json.dumps({"mode":"publish","batch":doc["batch_id"],"created":[p["slug"] for p,_,_,_ in fresh],"skipped":skipped,"existing_count":len(posts)+len(fresh)}))

def main():
    p=argparse.ArgumentParser();p.add_argument("--batch",required=True,type=Path);p.add_argument("--site-root",type=Path);p.add_argument("--backup-dir",type=Path);p.add_argument("--check-batch",action="store_true")
    args=p.parse_args()
    try:
        doc,prepared=parse_batch(args.batch)
        if args.check_batch:
            print(json.dumps({"mode":doc["mode"],"validated":len(prepared),"batch":doc["batch_id"]}));return 0
        require(args.site_root and args.backup_dir,"Site root and private backup directory are required")
        publish(args.site_root,args.backup_dir,doc,prepared);return 0
    except (ValueError,OSError,TypeError,KeyError) as e:
        print("Journal publisher refused batch: "+str(e),file=__import__("sys").stderr);return 1
if __name__=="__main__":raise SystemExit(main())
