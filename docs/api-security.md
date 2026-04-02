# API安全配置说明

## API对称密钥

项目已配置API安全对称密钥，用于API请求的签名和加密。

**密钥值：** `gCW+CGPXFa8XPWCp1Ql85X5Hoqb/WmawCzb0ruEQtZU=`

## 安全实现

### 1. 密钥管理

密钥存储在 `scaffold/services/security.js` 中，提供以下功能：

- **获取密钥**：`security.getApiSecretKey()`
- **设置密钥**：`security.setApiSecretKey(key)` - 支持动态更新
- **生成签名**：`security.generateSignature()` - 为请求生成签名
- **添加安全头**：`security.addSecurityHeaders()` - 自动为请求添加安全头

### 2. API请求签名

每个API请求会自动添加以下安全头：

- `X-API-Timestamp`: 请求时间戳
- `X-API-Signature`: 请求签名
- `X-API-Key`: API密钥（可选）

### 3. 签名算法

签名生成流程：

1. 构建待签名字符串：`METHOD&PATH&TIMESTAMP&PARAMS`
2. 参数按key排序并序列化
3. 使用密钥进行签名（HMAC-SHA256）
4. Base64编码签名结果

### 4. 使用方式

#### 自动签名（默认）

```javascript
const { request } = require('./services/api');

// 自动添加签名
await request('/entries/sync', {
  method: 'POST',
  data: { since: 1234567890, changes: [...] }
});
```

#### 禁用签名

```javascript
// 如果某个接口不需要签名
await request('/public/info', {
  method: 'GET',
  needSignature: false
});
```

## 安全建议

### 1. 密钥保护

⚠️ **重要**：
- 密钥不应硬编码在代码中（当前实现仅用于演示）
- 生产环境应该从服务器动态获取密钥
- 密钥应该定期轮换
- 不要将密钥提交到版本控制系统

### 2. 推荐方案

**方案一：从服务器获取密钥**
```javascript
// 应用启动时从服务器获取密钥
async function initSecurity() {
  const response = await request('/api/security/key', {
    method: 'GET',
    needSignature: false
  });
  security.setApiSecretKey(response.key);
}
```

**方案二：使用微信小程序云函数**
- 密钥存储在云函数中
- 客户端调用云函数进行签名
- 密钥不暴露给客户端

**方案三：后端签名**
- 客户端发送原始请求到后端
- 后端使用密钥进行签名
- 后端转发签名后的请求

### 3. 密钥更新

支持动态更新密钥：

```javascript
const { security } = require('./services/security');

// 从服务器获取新密钥并更新
const newKey = await fetchNewKeyFromServer();
security.setApiSecretKey(newKey);
```

## 后端验证

后端应该验证以下内容：

1. **时间戳验证**：检查请求时间戳是否在有效范围内（如5分钟内）
2. **签名验证**：使用相同算法验证签名是否正确
3. **密钥验证**：验证API密钥是否有效
4. **防重放攻击**：使用时间戳和nonce防止重放攻击

## 示例：后端签名验证（伪代码）

```python
import hmac
import hashlib
import base64
import time

def verify_signature(method, path, timestamp, params, signature, api_key):
    # 1. 检查时间戳（防止重放攻击）
    current_time = int(time.time() * 1000)
    if abs(current_time - timestamp) > 300000:  # 5分钟
        return False
    
    # 2. 构建待签名字符串
    sorted_params = '&'.join([f"{k}={json.dumps(v)}" for k, v in sorted(params.items())])
    sign_string = f"{method}&{path}&{timestamp}&{sorted_params}"
    
    # 3. 生成签名
    hmac_obj = hmac.new(
        api_key.encode('utf-8'),
        sign_string.encode('utf-8'),
        hashlib.sha256
    )
    expected_signature = base64.b64encode(hmac_obj.digest()).decode('utf-8')
    
    # 4. 验证签名
    return hmac.compare_digest(signature, expected_signature)
```

## 注意事项

1. **HTTPS必须**：所有API请求必须使用HTTPS协议
2. **密钥轮换**：定期更换API密钥
3. **日志记录**：记录所有API请求和签名验证结果
4. **错误处理**：签名验证失败时返回401错误
5. **性能考虑**：签名计算不应影响请求性能

## 当前实现状态

- ✅ 密钥管理模块已创建
- ✅ API请求自动添加安全头
- ⚠️ 签名算法使用简化实现（需要替换为HMAC-SHA256）
- ⚠️ 密钥硬编码（生产环境需要从服务器获取）

## 下一步改进

1. 集成 crypto-js 库实现真正的HMAC-SHA256签名
2. 实现从服务器动态获取密钥
3. 添加密钥轮换机制
4. 实现请求防重放保护（nonce机制）
