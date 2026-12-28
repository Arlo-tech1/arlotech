<?php
// CLI-only journal importer. No network, credentials or public API.
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

function check(bool $ok, string $message): void { if (!$ok) throw new RuntimeException($message); }
function regular(string $path, int $limit): string {
    check(is_file($path) && !is_link($path), 'Missing or unsafe file: ' . basename($path));
    $size=filesize($path); check($size!==false && $size <= $limit, 'File too large: '.basename($path));
    $data=file_get_contents($path); check($data!==false,'Unable to read file'); return $data;
}
function field(array $row, string $name, int $min, int $max): string {
    $v=$row[$name]??null;
    check(is_string($v) && strlen(trim($v)) >= $min && strlen(trim($v)) <= $max && !preg_match('/[\x00-\x1f]/',$v),'Invalid '.$name);
    return trim($v);
}
function hashText(string $v): string { return hash('sha256',$v); }
function matchLink(string $v): bool {
    if ($v==='' || preg_match('/[\x00-\x20\\\\]/',$v)) return false;
    if ($v[0]==='/' && !str_starts_with($v,'//')) return true;
    $u=parse_url($v);
    return is_array($u) && ($u['scheme']??'')==='https' && !empty($u['host']) && !isset($u['user']) && !isset($u['pass']);
}
function verifyHtml(string $body): void {
    // The paired Python validator also parses the exact same manifest in CI.
    // Independently allow only the explicitly supported article tags/attributes.
    $ok=['h2','h3','h4','p','ul','ol','li','a','strong','em','b','i','code','blockquote','br','small'];
    $stack=[]; $headings=0; $links=0;
    preg_match_all('/<[^>]*>/', $body, $all, PREG_OFFSET_CAPTURE);
    $last=0; $plain='';
    foreach ($all[0] as [$token,$offset]) {
        $between=substr($body,$last,$offset-$last);
        check(!str_contains($between,'<'),'Unescaped article markup'); $plain.=' '.$between;
        $last=$offset+strlen($token);
        if (preg_match('/^<\/([a-z0-9]+)>$/',$token,$m)) {
            check($stack && array_pop($stack)===$m[1],'Unbalanced article HTML'); continue;
        }
        if (preg_match('/^<a href="([^"]+)">$/',$token,$m) || preg_match("/^<a href='([^']+)'>$/",$token,$m)) {
            check(matchLink(html_entity_decode($m[1],ENT_QUOTES|ENT_HTML5,'UTF-8')),'Invalid article link');
            $links++; $stack[]='a'; continue;
        }
        check((bool)preg_match('/^<([a-z0-9]+)\s*(\/?)>$/',$token,$m),'Forbidden article markup or attribute');
        $tag=$m[1]; check(in_array($tag,$ok,true) && $tag!=='a','Forbidden article tag');
        if ($tag==='h2') $headings++;
        if ($tag!=='br') {check($m[2]==='','Invalid self closing tag');$stack[]=$tag;}
    }
    $tail=substr($body,$last);check(!str_contains($tail,'<'),'Unescaped article markup');$plain.=' '.$tail;
    $words=preg_split('/\s+/u',trim(html_entity_decode($plain,ENT_QUOTES|ENT_HTML5,'UTF-8')), -1, PREG_SPLIT_NO_EMPTY);
    check(!$stack && $headings>=4 && $links>=3 && is_array($words) && count($words)>=400,'Insufficient or unbalanced article content');
}
function parseBatch(string $folder): array {
    $doc=json_decode(regular($folder.'/manifest.json',3000000),true,512,JSON_THROW_ON_ERROR);
    check(is_array($doc) && ($doc['version']??null)===1 && is_string($doc['batch_id']??null) && preg_match('/^\d{4}-\d{2}-\d{2}(?:-[a-z0-9]{1,20})?$/D',$doc['batch_id'])===1 && is_array($doc['articles']??null) && array_is_list($doc['articles']),'Invalid manifest');
    if (($doc['mode']??null)==='probe') {check(count($doc['articles'])===0,'Probe cannot contain articles');return [$doc,[]];}
    check(($doc['mode']??null)==='publish' && count($doc['articles'])>=1 && count($doc['articles'])<=20,'Publish only 1–20 reviewed articles');
    $slugs=[];$titles=[];$images=[];$contents=[];$out=[];
    foreach ($doc['articles'] as $row) {
        check(is_array($row),'Invalid article');
        $slug=field($row,'slug',5,100);check(preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/D',$slug)===1,'Invalid slug');
        $title=field($row,'title',8,300);$key=strtolower(trim(preg_replace('/\s+/',' ',$title)));
        check(!isset($slugs[$slug]) && !isset($titles[$key]),'Duplicate title/slug');$slugs[$slug]=true;$titles[$key]=true;
        $excerpt=field($row,'excerpt',20,800);$category=field($row,'category',2,100);
        $read=field($row,'readTime',3,20);check(preg_match('/^[1-9]\d? min read$/D',$read)===1,'Invalid reading time');
        $alt=field($row,'imageAlt',5,500);field($row,'imageCredit',3,500);field($row,'imageLicense',3,800);
        $body=$row['content']??null;check(is_string($body) && strlen($body)>=1000 && strlen($body)<=100000,'Invalid article body');verifyHtml($body);
        $bodyHash=hashText($body);check(!isset($contents[$bodyHash]),'Duplicate article content');$contents[$bodyHash]=true;
        $coverPath='covers/'.$slug.'.webp';check(($row['imageFile']??null)===$coverPath && is_dir($folder.'/covers')&&!is_link($folder.'/covers'),'Invalid cover path');
        $cover=regular($folder.'/'.$coverPath,300000);$dims=@getimagesizefromstring($cover);
        check(is_array($dims) && $dims[0]===1200 && $dims[1]===630 && ($dims['mime']??'')==='image/webp' && substr($cover,0,4)==='RIFF' && substr($cover,8,4)==='WEBP' && unpack('V',substr($cover,4,4))[1]+8===strlen($cover),'Invalid WebP dimensions/container');
        $coverHash=hashText($cover);check(($row['imageSha256']??null)===$coverHash&&!isset($images[$coverHash]),'Cover digest mismatch or repeat');$images[$coverHash]=true;
        $post=['slug'=>$slug,'title'=>$title,'excerpt'=>$excerpt,'category'=>$category,'readTime'=>$read,'author'=>'Christopher Segun Ekundayo','featured'=>false,'status'=>'published','image'=>'/uploads/journal-'.$slug.'-'.substr($coverHash,0,16).'.webp','imageAlt'=>$alt,'content'=>$body];
        $digest=hashText(json_encode($post,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES));
        $out[]=[$post,$digest,$cover];
    }
    return [$doc,$out];
}
function store(string $site): array {
    check(is_dir($site)&&!is_link($site)&&is_dir($site.'/api')&&!is_link($site.'/api'),'Missing or unsafe site store');
    $file=$site.'/api/posts.json';$raw=regular($file,100000000);
    $posts=json_decode($raw,true,512,JSON_THROW_ON_ERROR);
    check(is_array($posts)&&array_is_list($posts),'Invalid existing blog store');
    $slugs=[];
    foreach($posts as $post){check(is_array($post)&&is_string($post['slug']??null)&&!isset($slugs[$post['slug']]),'Duplicate or invalid existing slug');$slugs[$post['slug']]=true;}
    return [$file,$raw,$posts];
}
function writeAtomic(string $file,string $bytes,int $mode,bool $replace):void {
    $temp=tempnam(dirname($file),'.journal-');
    check($temp!==false && dirname($temp)===dirname($file),'Failed to create same-directory temporary file');
    try {
        $h=fopen($temp,'wb');check($h!==false,'Failed to open file');
        try {
            $n=0;while($n<strlen($bytes)){$w=fwrite($h,substr($bytes,$n));check($w!==false&&$w>0,'Write failed');$n+=$w;}
            check(fflush($h),'Flush failed');if(function_exists('fsync'))check(fsync($h),'Sync failed');
            check(chmod($temp,$mode),'Permission preservation failed');
        } finally {fclose($h);}
        if ($replace) check(rename($temp,$file),'Atomic replacement failed');
        else {check(!file_exists($file)&&!is_link($file),'Destination already exists');check(link($temp,$file),'Exclusive file publication failed');}
    } finally {if(file_exists($temp)) unlink($temp);}
}
function publish(string $site,string $backup,array $doc,array $prepared):array {
    if($doc['mode']==='probe'){
        [$file,,$posts]=store($site);
        check(is_writable($file)&&is_writable($site.'/api')&&is_dir($site.'/uploads')&&!is_link($site.'/uploads')&&is_writable($site.'/uploads'),'Existing journal or uploads directory is not writable');
        check(function_exists('link')&&function_exists('getimagesizefromstring'),'Required PHP file/image functions unavailable');
        if(file_exists($backup))check(is_dir($backup)&&!is_link($backup)&&(fileperms($backup)&0077)===0&&is_writable($backup),'Existing backup directory is not private and writable');
        return ['mode'=>'probe','existing_count'=>count($posts),'writes'=>0];
    }
    check(is_dir($site.'/uploads')&&!is_link($site.'/uploads')&&is_dir($site.'/api')&&!is_link($site.'/api'),'Unsafe existing data or uploads directory');
    $lock=$site.'/api/.posts.lock';$deadline=microtime(true)+10;
    do {$h=@fopen($lock,'x');if($h!==false)break;usleep(50000);}while(microtime(true)<$deadline);
    check($h!==false,'Blog store busy; no changes');
    try {
        fwrite($h,(string)getmypid());fflush($h);
        [$file,$raw,$posts]=store($site);$by=[];$titles=[];
        foreach($posts as $p){$by[$p['slug']]=$p;$titles[strtolower(trim(preg_replace('/\s+/',' ',(string)($p['title']??''))))]=true;}
        $fresh=[];$skipped=[];
        foreach($prepared as [$post,$digest,$cover]){
            $slug=$post['slug'];$img=$site.'/uploads/'.basename($post['image']);
            if(isset($by[$slug])){
                $existing=$by[$slug];$match=($existing['editorial_digest']??null)===$digest&&($existing['status']??null)==='published'&&!in_array($existing['published']??true,[false,0,'false'],true);
                foreach($post as $k=>$v){if(($existing[$k]??null)!==$v)$match=false;}
                check($match,'Existing slug conflict: '.$slug);check(regular($img,300000)===$cover,'Existing cover conflict: '.$slug);$skipped[]=$slug;continue;
            }
            check(!isset($titles[strtolower(trim(preg_replace('/\s+/',' ',$post['title'])))])&&!file_exists($site.'/seo-pages/blog/'.$slug.'.html'),'Existing title or historical URL conflict: '.$slug);
            if(file_exists($img)||is_link($img))check(regular($img,300000)===$cover,'Cover path conflict: '.$slug);
            $fresh[]=[$post,$digest,$cover,$img];
        }
        if(!$fresh)return ['mode'=>'publish','batch'=>$doc['batch_id'],'created'=>[],'skipped'=>$skipped,'existing_count'=>count($posts)];
        if(!is_dir($backup)) check(mkdir($backup,0700,true),'Private backup directory creation failed');
        $siteReal=realpath($site);$backupReal=realpath($backup);check($siteReal!==false&&$backupReal!==false&&!is_link($backup)&&$backupReal!==$siteReal&&!str_starts_with($backupReal,$siteReal.'/')&&(fileperms($backup)&0077)===0,'Backup directory not private/outside webroot');
        $backupFile=$backup.'/journal-prepublish-'.gmdate('Ymd\THis\Z').'-'.$doc['batch_id'].'-'.getmypid().'.json';
        writeAtomic($backupFile,$raw,0600,false);
        $new=[];$created=[];$now=new DateTimeImmutable('now',new DateTimeZone('Africa/Lagos'));
        foreach($fresh as [$post,$digest,$cover,$img]){
            if(!file_exists($img))writeAtomic($img,$cover,0644,false);
            $new[]=$post+['date'=>$now->format('F j, Y'),'updated_at'=>gmdate('c'),'editorial_batch'=>$doc['batch_id'],'editorial_digest'=>$digest];$created[]=$post['slug'];
        }
        $payload=json_encode(array_merge($new,$posts),JSON_THROW_ON_ERROR|JSON_PRETTY_PRINT|JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
        $perms=fileperms($file);check($perms!==false,'Could not read store permissions');
        writeAtomic($file,$payload,$perms&0777,true);
        return ['mode'=>'publish','batch'=>$doc['batch_id'],'created'=>$created,'skipped'=>$skipped,'existing_count'=>count($posts)+count($fresh)];
    } finally {fclose($h);unlink($lock);}
}
try {
    $opts=getopt('', ['batch:','site-root:','backup-dir:','check-batch']);
    check(is_string($opts['batch']??null),'Batch directory required');
    [$doc,$prepared]=parseBatch($opts['batch']);
    if(isset($opts['check-batch'])) $result=['mode'=>$doc['mode'],'validated'=>count($prepared),'batch'=>$doc['batch_id']];
    else {check(is_string($opts['site-root']??null)&&is_string($opts['backup-dir']??null),'Site and backup directory required');$result=publish($opts['site-root'],$opts['backup-dir'],$doc,$prepared);}
    echo json_encode($result,JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES),PHP_EOL;
} catch(Throwable $e) {fwrite(STDERR,'Journal publisher refused batch: '.$e->getMessage().PHP_EOL);exit(1);}
