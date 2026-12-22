#!/usr/bin/env python3
import sys, io, hashlib, struct, json, zipfile, base64, pathlib
from cryptography.hazmat.primitives.serialization import load_der_public_key
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding, ec, rsa
def varint(buf,i):
  x=s=0
  while i<len(buf):
    b=buf[i];i+=1;x|=(b&127)<<s
    if b<128:return x,i
    s+=7
    if s>63:raise ValueError("oversize protobuf varint")
  raise ValueError("truncated protobuf")
def fields(buf):
  r=[];i=0
  while i<len(buf):
    tag,i=varint(buf,i)
    assert tag&7==2,"Unexpected CRX protobuf wire type"
    n,i=varint(buf,i);assert i+n<=len(buf)
    r.append((tag>>3,buf[i:i+n]));i+=n
  return r
raw=pathlib.Path(sys.argv[1]).read_bytes()
magic,version,size=struct.unpack('<4sII',raw[:12]); assert magic==b'Cr24' and version==3
head=fields(raw[12:12+size]);archive=raw[12+size:]
signed_header=dict(head)[10000]
signed_data=b'CRX3 SignedData\0'+struct.pack('<I',len(signed_header))+signed_header+archive
crxid=dict(fields(signed_header))[1];assert len(crxid)==16
expected_id='bcacfldlkkdogcmkkibnjlakofdplcbk'
def extension_id(b):return ''.join(chr(97+int(c,16)) for c in b.hex())
assert extension_id(crxid)==expected_id
key=None
for kind,proof in head:
  if kind not in (2,3):continue
  p=dict(fields(proof));pub=p[1];sig=p[2]
  if hashlib.sha256(pub).digest()[:16]!=crxid:continue
  pk=load_der_public_key(pub)
  if isinstance(pk,rsa.RSAPublicKey):pk.verify(sig,signed_data,padding.PKCS1v15(),hashes.SHA256())
  elif isinstance(pk,ec.EllipticCurvePublicKey):pk.verify(sig,signed_data,ec.ECDSA(hashes.SHA256()))
  else:raise ValueError("Unknown public key type")
  key=pub
assert key,"No verified signature for expected official extension key"
z=zipfile.ZipFile(io.BytesIO(archive));manifest=json.loads(z.read("manifest.json"))
assert manifest.get("name","").lower().find("varial")>=0
assert manifest['manifest_version']==3 and manifest['version']=='5.54.0'
if len(sys.argv)>2:
  dst=pathlib.Path(sys.argv[2]);dst.mkdir(parents=True,exist_ok=True)
  for ent in z.infolist():
    pp=pathlib.PurePosixPath(ent.filename)
    assert not pp.is_absolute() and '..' not in pp.parts
  z.extractall(dst)
  # Chromium unpacked extension uses manifest public key to derive official extension id.
  # No extension logic is edited. The key comes from the verified CRX3 signature.
  manifest['key']=base64.b64encode(key).decode()
  (dst/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print(json.dumps({"extensionId":expected_id,"version":manifest['version'],"manifestVersion":manifest['manifest_version'],"packageSha256":hashlib.sha256(raw).hexdigest(),"signedArchiveSha256":hashlib.sha256(archive).hexdigest(),"extensionKeySha256":hashlib.sha256(key).hexdigest(),"signatureVerified":True,"background":manifest.get("background"),"action":manifest.get("action")},indent=2))
