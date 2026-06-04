const express = require('express');
const multer = require('multer');
const XLSX = require('xlsx');
const { parse } = require('csv-parse/sync');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3000;

// Static files
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// Multer config for file uploads
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir);
const upload = multer({ dest: uploadDir });

// Helper: parse Excel file
function parseExcel(filePath) {
    const workbook = XLSX.readFile(filePath);
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    if (rows.length < 2) return [];

    // Map Chinese/English headers to fields
    const headers = rows[0].map(h => String(h).trim());
    const fieldMap = {
        '课程名称': 'name', '课程名': 'name', '课程': 'name', 'course': 'name', 'name': 'name',
        '教师': 'teacher', '老师': 'teacher', 'teacher': 'teacher',
        '教室': 'room', '地点': 'room', 'location': 'room', 'room': 'room',
        '星期': 'day', '周几': 'day', 'day': 'day', 'weekday': 'day',
        '开始时间': 'startTime', '开始节次': 'startPeriod', '节次': 'startTime', 'start': 'startTime',
        '结束时间': 'endTime', '结束节次': 'endPeriod', 'end': 'endTime',
        '备注': 'note', 'note': 'note', '备注': 'note',
    };

    const colIndex = {};
    headers.forEach((h, i) => {
        const key = fieldMap[h.toLowerCase()] || fieldMap[h] || null;
        if (key) colIndex[key] = i;
        else {
            // Try fuzzy match
            for (const [ch, en] of Object.entries(fieldMap)) {
                if (h.toLowerCase().includes(ch.toLowerCase()) || ch.toLowerCase().includes(h.toLowerCase())) {
                    colIndex[en] = i;
                    break;
                }
            }
        }
    });

    const courses = [];
    for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        if (!row || row.every(c => String(c).trim() === '')) continue;

        const name = colIndex.name != null ? String(row[colIndex.name] || '').trim() : '';
        if (!name) continue;

        courses.push({
            id: Date.now() + i + Math.random(),
            name,
            teacher: colIndex.teacher != null ? String(row[colIndex.teacher] || '').trim() : '',
            room: colIndex.room != null ? String(row[colIndex.room] || '').trim() : '',
            day: colIndex.day != null ? parseInt(row[colIndex.day]) || String(row[colIndex.day] || '').trim() : '',
            startTime: colIndex.startTime != null ? String(row[colIndex.startTime] || '').trim() : '',
            endTime: colIndex.endTime != null ? String(row[colIndex.endTime] || '').trim() : '',
            note: colIndex.note != null ? String(row[colIndex.note] || '').trim() : '',
        });
    }
    return courses;
}

// Helper: parse CSV file
function parseCSVFile(filePath) {
    const content = fs.readFileSync(filePath, 'utf-8');
    const records = parse(content, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        bom: true,
    });

    const fieldMap = {
        '课程名称': 'name', '课程名': 'name', '课程': 'name', 'course': 'name', 'name': 'name',
        '教师': 'teacher', '老师': 'teacher', 'teacher': 'teacher',
        '教室': 'room', '地点': 'room', 'location': 'room', 'room': 'room',
        '星期': 'day', '周几': 'day', 'day': 'day', 'weekday': 'day',
        '开始时间': 'startTime', '开始节次': 'startPeriod', '节次': 'startTime', 'start': 'startTime',
        '结束时间': 'endTime', '结束节次': 'endPeriod', 'end': 'endTime',
        '备注': 'note', 'note': 'note',
    };

    return records.map((rec, i) => {
        const course = { id: Date.now() + i + Math.random() };
        for (const [key, val] of Object.entries(rec)) {
            const mapped = fieldMap[key.trim().toLowerCase()] || fieldMap[key.trim()] || key.trim();
            course[mapped === 'name' || mapped === 'teacher' || mapped === 'room' ||
                   mapped === 'day' || mapped === 'startTime' || mapped === 'endTime' || mapped === 'note'
                ? mapped : mapped] = String(val || '').trim();
        }
        return course;
    }).filter(c => c.name);
}

// API: Upload and parse file (Excel/CSV)
app.post('/api/import', upload.single('file'), (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ error: '请上传文件' });

        const ext = path.extname(req.file.originalname).toLowerCase();
        let courses = [];

        if (ext === '.xlsx' || ext === '.xls') {
            courses = parseExcel(req.file.path);
        } else if (ext === '.csv') {
            courses = parseCSVFile(req.file.path);
        } else {
            fs.unlinkSync(req.file.path);
            return res.status(400).json({ error: '不支持的文件格式，请上传 .xlsx 或 .csv 文件' });
        }

        // Clean up uploaded file
        fs.unlinkSync(req.file.path);

        res.json({ success: true, courses, count: courses.length });
    } catch (err) {
        console.error('Import error:', err);
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
        res.status(500).json({ error: '文件解析失败: ' + err.message });
    }
});

// Start server
app.listen(PORT, () => {
    console.log(`📅 课程表 & 待办事项应用已启动`);
    console.log(`🌐 打开浏览器访问: http://localhost:${PORT}`);
});
